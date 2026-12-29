import { createHash, randomUUID } from 'node:crypto';
import { json, error, db, secrets, storage } from '@appdeploy/sdk';
import type { RouterContext, RouterResponse, RouterRoutes } from '@appdeploy/sdk';
import { listAll, str } from './core';
import { limit, waitText } from './engage';

/*
 * The only place that knows the Sign-Speak key. It is an encrypted AppDeploy secret, so it is
 * never in the page, the repository or a reply. The browser asks for one job at a time and the
 * server builds the request itself, so these routes cannot be used to reach the rest of the API.
 *
 * Live signing still goes straight from the browser to Sign-Speak: the server only hands out a
 * client secret that opens one call and stops working after a minute.
 */

const API = 'https://api.sign-speak.com/v1';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const LIVE = 'iris.5.glance';
const INTERIM = 'iris.5.glimpse';
const PRACTICE = 'iris.5.view';
const CAPTIONS = 'iris.5.gaze';
const SLG_MODEL = 'slg.3.md';
const BACKDROP = '#d9d2ff';
const AVATARS = ['v2-subject-1', 'v2-subject-2', 'v2-subject-3'];

let cachedKey = '';
async function apiKey(): Promise<string> {
  if (!cachedKey) cachedKey = (await secrets.readSecret('SIGNSPEAK_API_KEY')).trim();
  return cachedKey;
}

interface Refusal {
  code: string;
  status: number;
  message: string;
}

/** Problems come back as data, so the page can show plain words for each one. */
function refuse(r: Refusal): RouterResponse {
  return json({ refused: r });
}

async function ask(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<{ res?: Response; refused?: Refusal }> {
  let key: string;
  try {
    key = await apiKey();
  } catch {
    return { refused: { code: 'no_key', status: 503, message: '' } };
  }
  const form = body instanceof FormData;
  try {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: 'Bearer ' + key, ...(body !== undefined && !form ? { 'Content-Type': 'application/json' } : {}), ...extra },
      body: form ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined
    });
    if (res.ok) return { res };
    const e = ((await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } }).error || {};
    return { refused: { code: e.code || '', status: res.status, message: e.message || '' } };
  } catch {
    return { refused: { code: 'network', status: 502, message: '' } };
  }
}

async function pass(method: string, path: string, body?: unknown, extra?: Record<string, string>): Promise<RouterResponse> {
  const { res, refused } = await ask(method, path, body, extra);
  if (refused || !res) return refuse(refused!);
  return json(await res.json().catch(() => ({ ok: true })));
}

/** One allowance per connection and one for the whole site, so nobody can spend all the credit. */
async function tooMany(ctx: RouterContext, action: string, perHour: number, perDay: number): Promise<RouterResponse | null> {
  const ev = ctx.event as { requestContext?: { http?: { sourceIp?: string }; identity?: { sourceIp?: string } } };
  const ip = ev?.requestContext?.http?.sourceIp || ev?.requestContext?.identity?.sourceIp || '';
  if (ip) {
    // Only a short hash is kept, never the address.
    const who = 'ss-' + createHash('sha256').update('edeafyx|' + ip).digest('hex').slice(0, 20);
    const wait = await limit(who, action, perHour, HOUR);
    if (wait) return error('You have done this many times. Try again in ' + waitText(wait) + '.', 429);
  }
  const wait = await limit('guest-ss-' + action, action, perDay, DAY);
  return wait ? error('Many people are using this today. Try again in ' + waitText(wait) + '.', 429) : null;
}

const once = () => ({ 'Idempotency-Key': randomUUID() });
const bodyOf = (ctx: RouterContext) => (ctx.body || {}) as Record<string, unknown>;

/* Signing videos are shared: a line is signed once and later learners replay it ----------- */

interface SignedRec {
  g: string;
  at: number;
}
interface Generation {
  id: string;
  status: string;
  segments?: { text: string }[];
}
// Sign-Speak keeps results for 30 days.
const KEEP = 29 * DAY;

async function sign(ctx: RouterContext): Promise<RouterResponse> {
  const b = bodyOf(ctx);
  const text = str(b.text, 2000).replace(/\s+/g, ' ').trim();
  const avatar = str(b.avatar, 20);
  if (!text || !AVATARS.includes(avatar)) return error('That text cannot be signed.', 400);
  // The index holds a hash and a generation id. No text, video or person is stored.
  const table = 'signed:' + createHash('sha256').update([SLG_MODEL, avatar, BACKDROP, text].join('|')).digest('hex');
  const [hit] = await listAll<SignedRec>(table, 1);
  if (hit && Date.now() - hit.at < KEEP) {
    const { res } = await ask('GET', '/sign/generations/' + hit.g);
    const old = res ? ((await res.json()) as Generation) : null;
    const same = !!old && (old.segments || []).map((x) => x.text).join(' ').trim() === text;
    if (old && same && old.status !== 'failed' && old.status !== 'canceled') return json(old);
  }
  const stop = await tooMany(ctx, 'sign', 200, 3000);
  if (stop) return stop;
  const { res, refused } = await ask('POST', '/sign/generations', { model: SLG_MODEL, input: { text }, avatar, background: 'solid', background_color: BACKDROP }, once());
  if (refused || !res) return refuse(refused!);
  const g = (await res.json()) as Generation;
  const rec = { g: g.id, at: Date.now() } as unknown as Record<string, unknown>;
  if (hit) await db.update(table, [{ id: hit.id, record: rec }]);
  else await db.add(table, [rec]);
  return json(g);
}

/* Recorded videos arrive in parts, are joined for Sign-Speak, then removed ------------------ */

const PART = /^(\d{13})-[a-f0-9-]{36}$/;
const MAX_PARTS = 14; // 14 parts of 3 MB, about 40 MB
const folder = (id: string) => 'ss-up/' + id + '/';

async function dropUpload(id: string): Promise<void> {
  const { paths } = await storage.list({ prefix: folder(id), limit: 50 });
  if (paths.length) await storage.delete(paths);
}

/** Clears parts left behind by an upload that was closed half way. */
async function sweep(): Promise<void> {
  const { paths } = await storage.list({ prefix: 'ss-up/', limit: 100 });
  const old = paths.filter((p) => Date.now() - Number((p.split('/')[1] || '').slice(0, 13)) > HOUR);
  if (old.length) await storage.delete(old);
}

const VIDEO = /^video\/[a-z0-9.+-]{2,40}$/;
const FILE = /^file_[A-Za-z0-9]{8,80}$/;

export const signSpeakRoutes: RouterRoutes = {
  /** Opens the door for one live call. */
  'POST /api/ss/session': [
    async (ctx) => {
      const b = bodyOf(ctx);
      const want = Array.isArray(b.modalities) ? b.modalities : [];
      const modalities = ['slr', 'asr', 'slg'].filter((m) => want.includes(m));
      if (!modalities.length) return error('Choose what the call should carry.', 400);
      const stop = await tooMany(ctx, 'session', 60, 800);
      if (stop) return stop;
      const session: Record<string, unknown> = { modalities };
      if (modalities.includes('slr')) {
        session.slr = {
          model: LIVE,
          fps: 30, // the default is 15; fast handshapes read better at 30
          interim: { model: INTERIM, rate_hz: 2 },
          continuous: true,
          eagerness: 'balanced',
          sign_activity_detection: { enabled: true, autotrigger: true }
        };
      }
      if (modalities.includes('asr')) session.asr = { model: 'asr.1' };
      const avatar = AVATARS.includes(String(b.avatar)) ? b.avatar : 'v2-subject-2';
      // 900 kbps keeps a minute of signing under 7 MB on mobile data.
      if (modalities.includes('slg')) session.slg = { avatar, background: 'solid', background_color: BACKDROP, bitrate: 900000, quality: 'fast' };
      return pass('POST', '/realtime/client_secrets', { expires_after_seconds: 60, session }, modalities.includes('slr') ? { 'Sign-Speak-Beta': 'slr-continuous, sign-activity-detection' } : {});
    }
  ],

  'POST /api/ss/sign': [sign],
  'GET /api/ss/sign/:id': [
    async (ctx) => (/^slggen_[A-Za-z0-9]{8,80}$/.test(ctx.params.id) ? pass('GET', '/sign/generations/' + ctx.params.id) : error('That is not a valid id.', 400))
  ],

  /** Reads a signed clip: practice sentences with View, longer videos with Gaze and timed captions. */
  'POST /api/ss/read': [
    async (ctx) => {
      const b = bodyOf(ctx);
      const captions = b.kind === 'captions';
      const data = typeof b.data === 'string' ? b.data : '';
      const mime = str(b.mime, 50);
      const file = str(b.file, 90);
      if (file ? !FILE.test(file) : !data || !VIDEO.test(mime)) return error('That video could not be read.', 400);
      const stop = await tooMany(ctx, 'read', 80, 1200);
      if (stop) return stop;
      const input = file ? { file_id: file } : { data, mime_type: mime };
      return pass('POST', '/sign/translations', { model: captions ? CAPTIONS : PRACTICE, input, response_format: captions ? 'vtt' : 'json' }, once());
    }
  ],
  'GET /api/ss/read/:id': [
    async (ctx) => (/^[a-z]+_[A-Za-z0-9]{8,80}$/.test(ctx.params.id) ? pass('GET', '/sign/translations/' + ctx.params.id) : error('That is not a valid id.', 400))
  ],

  'POST /api/ss/part': [
    async (ctx) => {
      const b = bodyOf(ctx);
      const id = str(b.id, 60);
      const n = Number(b.n);
      const data = typeof b.data === 'string' ? b.data : '';
      if (!PART.test(id) || !Number.isInteger(n) || n < 0 || n >= MAX_PARTS || !data || data.length > 4.3e6) return error('That part of the video could not be saved.', 400);
      if (n === 0) {
        const stop = await tooMany(ctx, 'upload', 30, 300);
        if (stop) return stop;
        await sweep().catch(() => undefined);
      }
      // The prefix marks the part as text, so storage keeps it exactly as sent.
      const [ok] = await storage.write([{ path: folder(id) + String(n).padStart(2, '0') + '.txt', content: 'b64:' + data, contentType: 'text/plain' }]);
      return ok ? json({ ok: true }) : error('That part of the video could not be saved.', 500);
    }
  ],
  'POST /api/ss/file': [
    async (ctx) => {
      const b = bodyOf(ctx);
      const id = str(b.id, 60);
      const parts = Number(b.parts);
      const mime = str(b.mime, 50);
      if (!PART.test(id) || !Number.isInteger(parts) || parts < 1 || parts > MAX_PARTS || !VIDEO.test(mime)) return error('That video could not be read.', 400);
      try {
        const bits: Buffer[] = [];
        for (let n = 0; n < parts; n++) {
          const [p] = await storage.read([folder(id) + String(n).padStart(2, '0') + '.txt']);
          if (!p || !p.content || !p.content.startsWith('b64:')) return error('Part of the video did not arrive. Try again.', 409);
          bits.push(Buffer.from(p.content.slice(4), 'base64'));
        }
        const form = new FormData();
        form.append('purpose', 'input'); // must come before the file
        form.append('file', new Blob([new Uint8Array(Buffer.concat(bits))], { type: mime }), 'video.' + (mime.includes('webm') ? 'webm' : mime.includes('quicktime') ? 'mov' : 'mp4'));
        return await pass('POST', '/files', form);
      } finally {
        await dropUpload(id).catch(() => undefined);
      }
    }
  ],
  'GET /api/ss/file/:id': [async (ctx) => (FILE.test(ctx.params.id) ? pass('GET', '/files/' + ctx.params.id) : error('That is not a valid id.', 400))],
  'DELETE /api/ss/file/:id': [async (ctx) => (FILE.test(ctx.params.id) ? pass('DELETE', '/files/' + ctx.params.id) : error('That is not a valid id.', 400))],

  'POST /api/ss/speech': [
    async (ctx) => {
      const b = bodyOf(ctx);
      const input = str(b.text, 1000).trim();
      if (!input) return error('There is nothing to say.', 400);
      const stop = await tooMany(ctx, 'speech', 200, 3000);
      if (stop) return stop;
      const { res, refused } = await ask('POST', '/audio/speech', { model: 'tts.1', input, voice: b.voice === 'default-male' ? 'default-male' : 'default-female' });
      if (refused || !res) return refuse(refused!);
      return json({ mime: res.headers.get('content-type') || 'audio/mpeg', data: Buffer.from(await res.arrayBuffer()).toString('base64') });
    }
  ],

  /** "Fix this": the signer's correction. */
  'POST /api/ss/fix': [
    async (ctx) => {
      const b = bodyOf(ctx);
      const segment_id = str(b.segment, 120);
      const correction = str(b.correction, 1000).trim();
      if (!/^[A-Za-z0-9_-]{6,120}$/.test(segment_id) || !correction) return error('That correction could not be sent.', 400);
      const stop = await tooMany(ctx, 'fix', 60, 600);
      if (stop) return stop;
      return pass('POST', '/feedback', { segment_id, rating: 'bad', correction });
    }
  ]
};
