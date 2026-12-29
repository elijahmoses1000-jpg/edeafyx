import { json, error, requireAuth, db, ws } from '@appdeploy/sdk';
import type { RouterRoutes } from '@appdeploy/sdk';
import { cleanText, getProfile, isAdmin, listAll, str } from './core';
import { award, limit, waitText } from './engage';

/* ------------------------------------------------------------------ */
/* Community: posts, replies, likes and reports, pushed live over WS    */
/* ------------------------------------------------------------------ */

export const TOPICS = ['General', 'Learning sign', 'Jobs and work', 'Tech and apps', 'Rights and access', 'Business', 'Parents and family', 'Events', 'Wins'];

interface Post {
  userId: string;
  name: string;
  role: string;
  topic: string;
  text: string;
  likedBy: string[];
  replyCount: number;
  reports: string[];
  hidden: boolean;
  createdAt: number;
}

interface Reply {
  userId: string;
  name: string;
  role: string;
  text: string;
  createdAt: number;
}

const DAYS_SHOWN = 14;
const DAY = 24 * 60 * 60 * 1000;

function day(ts: number): string {
  return new Date(ts + 60 * 60 * 1000).toISOString().slice(0, 10);
}

// A post id carries its day, so the post can be found without scanning.
function splitId(pid: string): { d: string; id: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2})~([A-Za-z0-9_-]{1,80})$/.exec(pid || '');
  return m ? { d: m[1], id: m[2] } : null;
}

function shortName(full: string): string {
  const parts = (full || 'Member').trim().split(/\s+/);
  return parts[0] + (parts[1] ? ' ' + parts[1].charAt(0).toUpperCase() + '.' : '');
}

function view(pid: string, p: Post, me: string) {
  return {
    id: pid,
    name: p.name,
    role: p.role,
    topic: p.topic,
    text: p.text,
    likes: p.likedBy.length,
    liked: !!me && p.likedBy.includes(me),
    replyCount: p.replyCount,
    mine: !!me && p.userId === me,
    createdAt: p.createdAt
  };
}

async function loadPost(pid: string): Promise<{ table: string; id: string; post: Post } | null> {
  const s = splitId(pid);
  if (!s) return null;
  const table = 'cposts:' + s.d;
  const [post] = await db.get<Post>(table, [s.id]);
  return post ? { table, id: s.id, post } : null;
}

async function author(userId: string): Promise<{ name: string; role: string } | null> {
  const p = await getProfile(userId);
  if (!p) return null;
  return { name: p.role === 'ORGANIZATION' ? p.orgName : shortName(p.fullName), role: p.role };
}

/** Push an event to every open community screen. Dead connections are removed. */
async function broadcast(payload: Record<string, unknown>, except = '') {
  try {
    const subs = await listAll<{ cid: string; at: number }>('csubs', 400);
    const now = Date.now();
    const stale = subs.filter((s) => now - s.at > 12 * 60 * 60 * 1000).map((s) => s.id);
    const live = subs.filter((s) => now - s.at <= 12 * 60 * 60 * 1000 && s.cid !== except);
    const results = await Promise.all(
      live.map((s) =>
        ws
          .send([s.cid], { entity_type: 'community', entity_id: 'feed', type: 'entity.update', ...payload })
          .then((r) => ({ id: s.id, gone: !!r.gone }))
          .catch(() => ({ id: s.id, gone: false }))
      )
    );
    const gone = stale.concat(results.filter((r) => r.gone).map((r) => r.id));
    if (gone.length) await db.delete('csubs', gone.slice(0, 400));
  } catch (e) {
    console.warn('community broadcast failed', e);
  }
}

export const communityRoutes: RouterRoutes = {
  'GET /api/community/topics': [async () => json({ topics: TOPICS })],

  'GET /api/community/posts': [
    async (ctx) => {
      const topic = TOPICS.includes((ctx.query || {}).topic) ? ctx.query.topic : '';
      const me = str((ctx.query || {}).me, 80);
      const now = Date.now();
      const tables = Array.from({ length: DAYS_SHOWN }, (_, i) => 'cposts:' + day(now - i * DAY));
      const pages = await Promise.all(tables.map((t) => listAll<Post>(t, 200).then((items) => items.map((p) => ({ pid: t.slice(7) + '~' + p.id, p })))));
      const all = pages
        .flat()
        .filter((x) => !x.p.hidden && (!topic || x.p.topic === topic))
        .sort((a, b) => b.p.createdAt - a.p.createdAt)
        .slice(0, 80);
      return json({ posts: all.map((x) => view(x.pid, x.p, me)), topics: TOPICS });
    }
  ],

  'POST /api/community/posts': [
    requireAuth(),
    async (ctx) => {
      const b = (ctx.body || {}) as Record<string, unknown>;
      const text = cleanText(str(b.text, 1200));
      const topic = TOPICS.includes(str(b.topic, 40)) ? str(b.topic, 40) : 'General';
      if (text.length < 3) return error('Write a little more before you post.', 400);
      const who = await author(ctx.user!.userId);
      if (!who) return error('Finish setting up your account before you post.', 403);
      const wait = await limit(ctx.user!.userId, 'post', 12, 60 * 60 * 1000);
      if (wait) return error('You posted a lot in the last hour. Try again in ' + waitText(wait) + '.', 429);
      const post: Post = { userId: ctx.user!.userId, name: who.name, role: who.role, topic, text, likedBy: [], replyCount: 0, reports: [], hidden: false, createdAt: Date.now() };
      const d = day(post.createdAt);
      const [id] = await db.add('cposts:' + d, [post as unknown as Record<string, unknown>]);
      if (!id) return error('Could not post. Try again.', 500);
      const pid = d + '~' + id;
      await broadcast({ event: 'post', post: view(pid, post, '') }, str(b.connectionId, 120));
      const reward = await award(ctx.user!.userId, { xp: 3, badge: 'voice', name: who.name, role: who.role });
      return json({ post: view(pid, post, ctx.user!.userId), reward });
    }
  ],

  'DELETE /api/community/posts/:pid': [
    requireAuth(),
    async (ctx) => {
      const hit = await loadPost(ctx.params.pid);
      if (!hit) return error('Post not found.', 404);
      if (hit.post.userId !== ctx.user!.userId && !isAdmin(ctx)) return error('You can only delete your own posts.', 403);
      await db.delete(hit.table, [hit.id]);
      await broadcast({ event: 'delete', id: ctx.params.pid });
      return json({ ok: true });
    }
  ],

  'POST /api/community/posts/:pid/like': [
    requireAuth(),
    async (ctx) => {
      const hit = await loadPost(ctx.params.pid);
      if (!hit || hit.post.hidden) return error('Post not found.', 404);
      const me = ctx.user!.userId;
      const p = hit.post;
      const on = !p.likedBy.includes(me);
      p.likedBy = on ? p.likedBy.concat([me]).slice(-2000) : p.likedBy.filter((x) => x !== me);
      await db.update(hit.table, [{ id: hit.id, record: p as unknown as Record<string, unknown> }]);
      await broadcast({ event: 'like', id: ctx.params.pid, likes: p.likedBy.length }, str((ctx.body as Record<string, unknown>)?.connectionId, 120));
      return json({ likes: p.likedBy.length, liked: on });
    }
  ],

  'POST /api/community/posts/:pid/report': [
    requireAuth(),
    async (ctx) => {
      const hit = await loadPost(ctx.params.pid);
      if (!hit) return error('Post not found.', 404);
      const me = ctx.user!.userId;
      const p = hit.post;
      if (!p.reports.includes(me)) p.reports.push(me);
      // Three separate reports hide a post until an admin looks at it.
      if (p.reports.length >= 3 || isAdmin(ctx)) p.hidden = true;
      await db.update(hit.table, [{ id: hit.id, record: p as unknown as Record<string, unknown> }]);
      if (p.hidden) await broadcast({ event: 'delete', id: ctx.params.pid });
      return json({ ok: true, hidden: p.hidden });
    }
  ],

  'GET /api/community/posts/:pid/replies': [
    async (ctx) => {
      const hit = await loadPost(ctx.params.pid);
      if (!hit || hit.post.hidden) return error('Post not found.', 404);
      const list = await listAll<Reply>('creplies:' + ctx.params.pid, 300);
      list.sort((a, b) => a.createdAt - b.createdAt);
      return json({ replies: list.map((r) => ({ id: r.id, name: r.name, role: r.role, text: r.text, createdAt: r.createdAt })) });
    }
  ],

  'POST /api/community/posts/:pid/replies': [
    requireAuth(),
    async (ctx) => {
      const hit = await loadPost(ctx.params.pid);
      if (!hit || hit.post.hidden) return error('Post not found.', 404);
      const b = (ctx.body || {}) as Record<string, unknown>;
      const text = cleanText(str(b.text, 600));
      if (text.length < 2) return error('Write your reply first.', 400);
      const who = await author(ctx.user!.userId);
      if (!who) return error('Finish setting up your account before you reply.', 403);
      const wait = await limit(ctx.user!.userId, 'reply', 40, 60 * 60 * 1000);
      if (wait) return error('Take a short break. Try again in ' + waitText(wait) + '.', 429);
      if (hit.post.replyCount >= 300) return error('This conversation is full. Start a new post.', 400);
      const reply: Reply = { userId: ctx.user!.userId, name: who.name, role: who.role, text, createdAt: Date.now() };
      const [rid] = await db.add('creplies:' + ctx.params.pid, [reply as unknown as Record<string, unknown>]);
      if (!rid) return error('Could not reply. Try again.', 500);
      const fresh = await loadPost(ctx.params.pid);
      const count = fresh ? fresh.post.replyCount + 1 : hit.post.replyCount + 1;
      if (fresh) await db.update(fresh.table, [{ id: fresh.id, record: { ...fresh.post, replyCount: count } as unknown as Record<string, unknown> }]);
      const out = { id: rid, name: reply.name, role: reply.role, text: reply.text, createdAt: reply.createdAt };
      await broadcast({ event: 'reply', id: ctx.params.pid, replyCount: count, reply: out }, str(b.connectionId, 120));
      return json({ reply: out, replyCount: count });
    }
  ],

  'POST /api/community/subscribe': [
    async (ctx) => {
      const cid = str((ctx.body as Record<string, unknown>)?.connection_id, 120);
      if (!cid) return error('Missing connection.', 400);
      const subs = await listAll<{ cid: string }>('csubs', 400);
      if (!subs.some((s) => s.cid === cid)) {
        if (subs.length >= 400) {
          const oldest = subs.slice(0, 50).map((s) => s.id);
          await db.delete('csubs', oldest);
        }
        await db.add('csubs', [{ cid, at: Date.now() }]);
      }
      return json({ ok: true });
    }
  ],

  'POST /api/community/unsubscribe': [
    async (ctx) => {
      const cid = str((ctx.body as Record<string, unknown>)?.connection_id, 120);
      if (!cid) return json({ ok: true });
      const subs = await listAll<{ cid: string }>('csubs', 400);
      const mine = subs.filter((s) => s.cid === cid).map((s) => s.id);
      if (mine.length) await db.delete('csubs', mine);
      return json({ ok: true });
    }
  ]
};
