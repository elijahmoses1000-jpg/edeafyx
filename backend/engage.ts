import { db } from '@appdeploy/sdk';
import { listAll } from './core';

/* ------------------------------------------------------------------ */
/* Progress, streaks, badges and daily quests                          */
/* ------------------------------------------------------------------ */

export interface Stats {
  userId: string;
  name: string;
  role: string;
  xp: number;
  weekXp: number;
  weekKey: string;
  streak: number;
  bestStreak: number;
  lastDay: string;
  badges: string[];
  counters: Record<string, number>;
  daily: { day: string; lessons: number; practice: number; lookups: number; practiceXp: number; lookupXp: number; questBonus: boolean };
  lbId: string;
  updatedAt: number;
}

export const BADGES: Record<string, { title: string; detail: string }> = {
  'first-lesson': { title: 'First lesson', detail: 'Finished a signed lesson' },
  'first-check': { title: 'Checked in', detail: 'Took a module check' },
  'perfect-check': { title: 'Clean sweep', detail: 'Scored 100 percent on a module check' },
  certified: { title: 'Certified', detail: 'Passed a final evaluation' },
  'streak-3': { title: 'Three day run', detail: 'Learned three days in a row' },
  'streak-7': { title: 'Week strong', detail: 'Learned seven days in a row' },
  fingerspeller: { title: 'Fingerspeller', detail: 'Signed 50 letters in the Sign Lab' },
  lexicon: { title: 'Word collector', detail: 'Looked up 25 signs in the dictionary' },
  voice: { title: 'Class voice', detail: 'Posted in a course chat' },
  reviewer: { title: 'Reviewer', detail: 'Reviewed a course' }
};

export function dayStr(ts = Date.now()): string {
  return new Date(ts + 60 * 60 * 1000).toISOString().slice(0, 10); // West Africa Time (UTC+1)
}

function weekStr(ts = Date.now()): string {
  const d = new Date(ts + 60 * 60 * 1000);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

export function levelFor(xp: number): { level: number; title: string; floor: number; next: number } {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
  const titles = ['Newcomer', 'Explorer', 'Learner', 'Signer', 'Achiever', 'Scholar', 'Mentor', 'Champion'];
  return {
    level,
    title: titles[Math.min(titles.length - 1, level - 1)],
    floor: (level - 1) * (level - 1) * 50,
    next: level * level * 50
  };
}

function blank(userId: string): Stats {
  return {
    userId,
    name: '',
    role: '',
    xp: 0,
    weekXp: 0,
    weekKey: weekStr(),
    streak: 0,
    bestStreak: 0,
    lastDay: '',
    badges: [],
    counters: {},
    daily: { day: dayStr(), lessons: 0, practice: 0, lookups: 0, practiceXp: 0, lookupXp: 0, questBonus: false },
    lbId: '',
    updatedAt: Date.now()
  };
}

export async function getStats(userId: string): Promise<{ id: string; stats: Stats }> {
  const items = await listAll<Stats>('stats:' + userId, 1);
  if (items.length) {
    const { id, ...rest } = items[0];
    return { id, stats: { ...blank(userId), ...(rest as Stats) } };
  }
  return { id: '', stats: blank(userId) };
}

export interface AwardInput {
  xp: number;
  counter?: string;
  daily?: 'lessons' | 'practice' | 'lookups';
  dailyAmount?: number;
  badge?: string;
  name?: string;
  role?: string;
}

export interface AwardResult {
  gained: number;
  xp: number;
  newBadges: string[];
  questBonus: number;
  streak: number;
}

export async function award(userId: string, input: AwardInput): Promise<AwardResult> {
  const { id, stats } = await getStats(userId);
  const today = dayStr();
  const yesterday = dayStr(Date.now() - 86400000);
  if (stats.daily.day !== today) {
    stats.daily = { day: today, lessons: 0, practice: 0, lookups: 0, practiceXp: 0, lookupXp: 0, questBonus: false };
  }
  if (stats.weekKey !== weekStr()) {
    stats.weekKey = weekStr();
    stats.weekXp = 0;
  }
  if (stats.lastDay !== today) {
    stats.streak = stats.lastDay === yesterday ? stats.streak + 1 : 1;
    stats.lastDay = today;
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  }
  if (input.name) stats.name = input.name;
  if (input.role) stats.role = input.role;

  let gained = Math.max(0, Math.round(input.xp));
  if (input.counter) stats.counters[input.counter] = (stats.counters[input.counter] || 0) + (input.dailyAmount || 1);
  if (input.daily) stats.daily[input.daily] += input.dailyAmount || 1;

  const newBadges: string[] = [];
  const give = (b: string) => {
    if (BADGES[b] && !stats.badges.includes(b)) {
      stats.badges.push(b);
      newBadges.push(b);
    }
  };
  if (input.badge) give(input.badge);
  if ((stats.counters.lessons || 0) >= 1) give('first-lesson');
  if ((stats.counters.checks || 0) >= 1) give('first-check');
  if ((stats.counters.practice || 0) >= 50) give('fingerspeller');
  if ((stats.counters.lookups || 0) >= 25) give('lexicon');
  if (stats.streak >= 3) give('streak-3');
  if (stats.streak >= 7) give('streak-7');

  let questBonus = 0;
  if (!stats.daily.questBonus && stats.daily.lessons >= 1 && stats.daily.practice >= 10 && stats.daily.lookups >= 3) {
    stats.daily.questBonus = true;
    questBonus = 25;
  }
  gained += questBonus;
  stats.xp += gained;
  stats.weekXp += gained;
  stats.updatedAt = Date.now();

  // Leaderboard row, one per person, kept in step with the stats record.
  const row = { userId, name: stats.name || 'Learner', role: stats.role, xp: stats.xp, weekXp: stats.weekXp, weekKey: stats.weekKey, streak: stats.streak, updatedAt: stats.updatedAt };
  if (stats.lbId) {
    await db.update('leaderboard', [{ id: stats.lbId, record: row }]);
  } else if (gained > 0) {
    const [lb] = await db.add('leaderboard', [row]);
    if (lb) stats.lbId = lb;
  }

  if (id) await db.update('stats:' + userId, [{ id, record: stats as unknown as Record<string, unknown> }]);
  else await db.add('stats:' + userId, [stats as unknown as Record<string, unknown>]);
  return { gained, xp: stats.xp, newBadges, questBonus, streak: stats.streak };
}

export function publicProgress(stats: Stats) {
  const today = dayStr();
  const daily = stats.daily.day === today ? stats.daily : { day: today, lessons: 0, practice: 0, lookups: 0, practiceXp: 0, lookupXp: 0, questBonus: false };
  const alive = stats.lastDay === today || stats.lastDay === dayStr(Date.now() - 86400000);
  return {
    xp: stats.xp,
    weekXp: stats.weekKey === weekStr() ? stats.weekXp : 0,
    streak: alive ? stats.streak : 0,
    bestStreak: stats.bestStreak,
    level: levelFor(stats.xp),
    badges: Object.keys(BADGES).map((k) => ({ key: k, ...BADGES[k], earned: stats.badges.includes(k) })),
    counters: stats.counters,
    quests: [
      { key: 'lessons', title: 'Finish a signed lesson', done: Math.min(daily.lessons, 1), target: 1 },
      { key: 'practice', title: 'Sign 10 letters in the Sign Lab', done: Math.min(daily.practice, 10), target: 10 },
      { key: 'lookups', title: 'Look up 3 signs', done: Math.min(daily.lookups, 3), target: 3 }
    ],
    questBonus: daily.questBonus
  };
}

/* ------------------------------------------------------------------ */
/* Rate limiting                                                       */
/* ------------------------------------------------------------------ */

interface Buckets {
  userId: string;
  buckets: Record<string, { start: number; count: number }>;
}

/** Fixed window limiter per user and action. Returns seconds to wait, or 0 when allowed. */
export async function limit(userId: string, action: string, max: number, windowMs: number): Promise<number> {
  const items = await listAll<Buckets>('rl:' + userId, 1);
  const now = Date.now();
  const rec: Buckets = items.length ? { userId, buckets: items[0].buckets || {} } : { userId, buckets: {} };
  const b = rec.buckets[action];
  if (b && now - b.start < windowMs) {
    if (b.count >= max) return Math.ceil((windowMs - (now - b.start)) / 1000);
    b.count += 1;
  } else {
    rec.buckets[action] = { start: now, count: 1 };
  }
  if (items.length) await db.update('rl:' + userId, [{ id: items[0].id, record: rec as unknown as Record<string, unknown> }]);
  else await db.add('rl:' + userId, [rec as unknown as Record<string, unknown>]);
  return 0;
}

export function waitText(seconds: number): string {
  if (seconds < 90) return seconds + ' seconds';
  const m = Math.ceil(seconds / 60);
  if (m < 90) return m + ' minutes';
  return Math.ceil(m / 60) + ' hours';
}
