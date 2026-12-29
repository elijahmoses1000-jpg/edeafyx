import { json, error, db } from '@appdeploy/sdk';
import type { RouterRoutes } from '@appdeploy/sdk';
import { listAll, str } from './core';
import { limit, waitText } from './engage';

/*
 * Shared index of signing videos made with Sign-Speak.
 * The key is a SHA-256 of model, avatar and text. The value is a Sign-Speak generation id, so
 * a lesson line is generated once and every later learner replays it without a new job.
 * No text, video or person is stored here. The browser checks that the generation it gets
 * back carries the exact text it asked for, so a wrong id can never show the wrong signing.
 */

interface SignedRec {
  g: string;
  at: number;
}

const KEY = /^[a-f0-9]{64}$/;
const GEN = /^slggen_[A-Za-z0-9]{8,80}$/;
// Sign-Speak keeps results for 30 days.
const KEEP = 29 * 24 * 60 * 60 * 1000;

export const signSpeakRoutes: RouterRoutes = {
  'GET /api/signed/:key': [
    async (ctx) => {
      const key = str(ctx.params.key, 64);
      if (!KEY.test(key)) return error('That is not a valid key.', 400);
      const [hit] = await listAll<SignedRec>('signed:' + key, 1);
      return json({ generationId: hit && Date.now() - hit.at < KEEP ? hit.g : '' });
    }
  ],

  'POST /api/signed': [
    async (ctx) => {
      const b = (ctx.body || {}) as Record<string, unknown>;
      const key = str(b.key, 64);
      const g = str(b.generationId, 90);
      if (!KEY.test(key) || !GEN.test(g)) return error('That signing video could not be saved.', 400);
      const wait = await limit('guest-signed', 'signed', 3000, 24 * 60 * 60 * 1000);
      if (wait) return error('Try again in ' + waitText(wait) + '.', 429);
      const rec: SignedRec = { g, at: Date.now() };
      const [hit] = await listAll<SignedRec>('signed:' + key, 1);
      if (hit) await db.update('signed:' + key, [{ id: hit.id, record: rec as unknown as Record<string, unknown> }]);
      else await db.add('signed:' + key, [rec as unknown as Record<string, unknown>]);
      return json({ ok: true });
    }
  ]
};
