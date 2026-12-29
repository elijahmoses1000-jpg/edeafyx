import { api } from '@appdeploy/client';

/*
 * Sign-Speak REST client (https://docs.sign-speak.com, base https://api.sign-speak.com/v1).
 *
 * Every call goes straight from the learner's browser to Sign-Speak with a publishable key
 * (s8k_pk_...), the key type Sign-Speak issues for browsers. Signing video never passes
 * through the EdeafyX server. The key is read at run time from /signspeak.json, which is
 * left out of the repository.
 */

export const API = 'https://api.sign-speak.com/v1';

/** Each IRIS 5 size has one job in EdeafyX. */
export const IRIS = {
  interim: 'iris.5.glimpse', // fastest: words appear while the person is still signing
  live: 'iris.5.glance', // real-time default: locks the live caption
  practice: 'iris.5.view', // checks a recorded practice sentence
  captions: 'iris.5.gaze' // most accurate on longer video: writes caption files
} as const;
export const SLG_MODEL = 'slg.3.md';
export const ASR_MODEL = 'asr.1';
export const TTS_MODEL = 'tts.1';

export const BACKDROP = '#d9d2ff';

export const AVATARS: { id: string; name: string }[] = [
  { id: 'v2-subject-2', name: 'Signer A' },
  { id: 'v2-subject-1', name: 'Signer B' },
  { id: 'v2-subject-3', name: 'Signer C' }
];

export type JobStatus = 'queued' | 'in_progress' | 'completed' | 'failed' | 'canceled';

export interface Segment {
  id: string;
  start: number;
  end: number;
  text: string;
  status?: 'tentative' | 'finalizing' | 'final';
}

export interface Media {
  file_id: string;
  url: string;
  expires_at: number;
  mime_type: string;
  duration_sec: number | null;
}

interface Job {
  id: string;
  status: JobStatus;
  model: string;
  error: { code?: string; message?: string } | null;
  segments: Segment[];
}

export interface Translation extends Job {
  text: string | null;
  confidence: number | null;
  caption_file: Media | null;
}

export interface Generation extends Job {
  avatar: string;
  output: Media | null;
}

/* Call log ------------------------------------------------------------ */

export interface CallLog {
  id: number;
  method: string;
  path: string;
  note: string;
  status: string;
  ms: number;
  requestId: string;
  at: number;
}

let logs: CallLog[] = [];
let logId = 0;
const watchers = new Set<() => void>();

export function getCalls(): CallLog[] {
  return logs;
}
export function watchCalls(fn: () => void): () => void {
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
  };
}
export function addCall(entry: Omit<CallLog, 'id' | 'at'>): number {
  logId += 1;
  logs = [{ ...entry, id: logId, at: Date.now() }, ...logs].slice(0, 40);
  watchers.forEach((w) => w());
  return logId;
}
function updateCall(id: number, patch: Partial<CallLog>) {
  logs = logs.map((l) => (l.id === id ? { ...l, ...patch } : l));
  watchers.forEach((w) => w());
}

/* Errors -------------------------------------------------------------- */

export class SignSpeakError extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** Plain words for the errors a learner can meet. */
function friendly(code: string, status: number, raw: string): string {
  if (code === 'no_key' || code === 'invalid_api_key' || code === 'missing_api_key') return 'The Sign-Speak connection is not set up on this site yet.';
  if (code === 'insufficient_credits' || code === 'quota_exceeded' || code === 'account_suspended') return 'The signing service has used up its allowance for now. Try again later.';
  if (code === 'too_many_waiting') return 'Many people are signing right now. Try again in a few minutes.';
  if (code === 'unsupported_media') return 'This file could not be read as a video. Try an MP4, MOV or WebM file.';
  if (code === 'payload_too_large') return 'This video is too large. Choose a shorter one.';
  if (status === 429 || status === 503) return 'The signing service is busy. Try again in a minute.';
  if (status === 0) return 'Could not reach the signing service. Check your connection and try again.';
  return raw || 'The signing service could not do that. Try again.';
}

/* Transport ------------------------------------------------------------ */

let keyPromise: Promise<string> | null = null;

export function publishableKey(): Promise<string> {
  if (!keyPromise) {
    keyPromise = fetch('./signspeak.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { publishableKey?: string } | null) => {
        const key = (d && d.publishableKey) || '';
        // Only a publishable key may live in a browser, so refuse any other kind.
        if (!key.startsWith('s8k_pk_')) throw new Error('no key');
        return key;
      })
      .catch(() => {
        keyPromise = null;
        throw new SignSpeakError(friendly('no_key', 0, ''), 'no_key', 0);
      });
  }
  return keyPromise;
}

const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = window.setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      window.clearTimeout(t);
      reject(new DOMException('Stopped', 'AbortError'));
    });
  });

interface CallOptions {
  body?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
  note?: string;
  signal?: AbortSignal;
  quiet?: boolean;
}

async function send(method: string, path: string, o: CallOptions = {}): Promise<Response> {
  const key = await publishableKey();
  const headers: Record<string, string> = { Authorization: 'Bearer ' + key, ...o.headers };
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  const t0 = performance.now();
  const row = o.quiet ? 0 : addCall({ method, path, note: o.note || '', status: '...', ms: 0, requestId: '' });
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(API + path, { method, headers, body: o.form || (o.body !== undefined ? JSON.stringify(o.body) : undefined), signal: o.signal });
    } catch (e) {
      if (row) updateCall(row, { status: 'failed', ms: Math.round(performance.now() - t0) });
      if ((e as Error).name === 'AbortError') throw e;
      throw new SignSpeakError(friendly('network', 0, ''), 'network', 0);
    }
    if (row) updateCall(row, { status: String(res.status), ms: Math.round(performance.now() - t0), requestId: res.headers.get('request-id') || '' });
    if (res.ok) return res;
    const err = ((await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } }).error || {};
    const code = err.code || '';
    // Only these are worth repeating unchanged, and Retry-After says when.
    const again = code === 'rate_limited' || res.status === 500 || res.status === 503;
    if (again && attempt < 2) {
      await pause(Math.min(8000, (Number(res.headers.get('retry-after')) || 1.5 * (attempt + 1)) * 1000), o.signal);
      continue;
    }
    throw new SignSpeakError(friendly(code, res.status, err.message || ''), code, res.status);
  }
}

export async function call<T>(method: string, path: string, o: CallOptions = {}): Promise<T> {
  const res = await send(method, path, o);
  return (await res.json()) as T;
}

/** Follows a background job until it ends. Polling shows as one line in the call log. */
async function follow<T extends Job>(path: string, id: string, signal?: AbortSignal, onStatus?: (s: JobStatus) => void): Promise<T> {
  const t0 = performance.now();
  const row = addCall({ method: 'GET', path: path + '/{id}', note: 'waiting for the result', status: '...', ms: 0, requestId: '' });
  for (let n = 0; ; n++) {
    const job = await call<T>('GET', path + '/' + id, { signal, quiet: true });
    onStatus?.(job.status);
    updateCall(row, { status: job.status, ms: Math.round(performance.now() - t0) });
    if (job.status === 'completed') return job;
    if (job.status === 'failed' || job.status === 'canceled') {
      throw new SignSpeakError(friendly(job.error?.code || '', 422, job.error?.message || ''), job.error?.code || job.status, 422);
    }
    if (performance.now() - t0 > 10 * 60 * 1000) throw new SignSpeakError('This is taking too long. Try a shorter video.', 'timeout', 408);
    await pause(n < 12 ? 1000 : 2500, signal);
  }
}

export function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

/* Signing to English (IRIS 5) ------------------------------------------ */

/** A short clip goes inline, so a practice check needs no stored file. */
export async function translateClip(clip: Blob, model: string, signal?: AbortSignal, onStatus?: (s: JobStatus) => void): Promise<Translation> {
  const data = await blobToBase64(clip);
  const job = await call<Translation>('POST', '/sign/translations', {
    body: { model, input: { data, mime_type: (clip.type || 'video/webm').split(';')[0] }, response_format: 'json' },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    note: model,
    signal
  });
  return follow<Translation>('/sign/translations', job.id, signal, onStatus);
}

/** A longer video is uploaded, translated with timed captions, then deleted from Sign-Speak. */
export async function captionVideo(file: File, signal?: AbortSignal, onStage?: (s: 'uploading' | 'reading' | 'captioning') => void): Promise<Translation> {
  onStage?.('uploading');
  const form = new FormData();
  form.append('purpose', 'input'); // must come before the file
  form.append('file', file, file.name);
  let f = await call<{ id: string; status: string }>('POST', '/files', { form, note: Math.max(1, Math.round(file.size / 1e6)) + ' MB', signal });
  try {
    onStage?.('reading');
    for (let n = 0; f.status === 'processing' && n < 120; n++) {
      await pause(1000, signal);
      f = await call('GET', '/files/' + f.id, { signal, quiet: true });
    }
    if (f.status !== 'ready') throw new SignSpeakError(friendly('unsupported_media', 422, ''), 'unsupported_media', 422);
    onStage?.('captioning');
    const job = await call<Translation>('POST', '/sign/translations', {
      body: { model: IRIS.captions, input: { file_id: f.id }, response_format: 'vtt' },
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      note: IRIS.captions + ', vtt',
      signal
    });
    return await follow<Translation>('/sign/translations', job.id, signal);
  } finally {
    // The caption text is all we need, so the video does not stay behind.
    call('DELETE', '/files/' + f.id, { note: 'remove the video' }).catch(() => undefined);
  }
}

/** Sends a signer's correction back to Sign-Speak. */
export function correctSegment(segmentId: string, correction: string): Promise<unknown> {
  return call('POST', '/feedback', { body: { segment_id: segmentId, rating: 'bad', correction }, note: 'correction' });
}

/* English to signing ----------------------------------------------------- */

export async function signText(text: string, avatar: string, signal?: AbortSignal, onStatus?: (s: JobStatus) => void): Promise<Generation> {
  const job = await call<Generation>('POST', '/sign/generations', {
    // A solid backdrop also makes the clip far smaller: about 0.1 MB instead of 8 to 10 MB a sentence.
    body: { model: SLG_MODEL, input: { text }, avatar, background: 'solid', background_color: BACKDROP },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    note: SLG_MODEL + ', ' + avatar,
    signal
  });
  return follow<Generation>('/sign/generations', job.id, signal, onStatus);
}

const clips = new Map<string, Promise<string>>();

async function keyFor(text: string, avatar: string): Promise<string> {
  const raw = new TextEncoder().encode([SLG_MODEL, avatar, BACKDROP, text].join('|'));
  const hash = await crypto.subtle.digest('SHA-256', raw);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function findOrSign(text: string, avatar: string, onStatus?: (s: JobStatus) => void): Promise<string> {
  const key = await keyFor(text, avatar);
  let g: Generation | null = null;
  try {
    const { data } = await api.get('/api/signed/' + key);
    if (data.generationId) {
      const old = await call<Generation>('GET', '/sign/generations/' + data.generationId, { note: 'signed before, no new job' });
      // Trust a shared result only when it signs exactly this text.
      const same = old.segments.map((x) => x.text).join(' ').trim() === text;
      if (old.status === 'completed' && old.output?.url && same) g = old;
    }
  } catch {
    /* no shared copy, so sign it now */
  }
  if (!g) {
    g = await signText(text, avatar, undefined, onStatus);
    api.post('/api/signed', { key, generationId: g.id }).catch(() => undefined);
  }
  const url = g.output?.url;
  if (!url) throw new SignSpeakError('The signing video is not ready. Try again.', 'no_output', 502);
  return url;
}

/** A playable signing clip for one sentence, made once and then reused. */
export function signingClip(text: string, avatar: string, onStatus?: (s: JobStatus) => void): Promise<string> {
  const clean = text.replace(/\s+/g, ' ').trim();
  const k = avatar + '|' + clean;
  let p = clips.get(k);
  if (!p) {
    p = findOrSign(clean, avatar, onStatus);
    clips.set(k, p);
    // The link to a clip stops working after an hour, so ask for a fresh one before that.
    p.then(() => window.setTimeout(() => clips.delete(k), 50 * 60 * 1000), () => clips.delete(k));
  }
  return p;
}

/* Voice ------------------------------------------------------------------- */

export async function speak(text: string, voice: 'default-female' | 'default-male' = 'default-female'): Promise<Blob> {
  const res = await send('POST', '/audio/speech', { body: { model: TTS_MODEL, input: text.slice(0, 4096), voice }, note: TTS_MODEL });
  return res.blob();
}

/** Plays a voice clip and resolves when it ends. */
export function playBlob(blob: Blob): Promise<void> {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  return new Promise<void>((resolve) => {
    const end = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onended = end;
    audio.onerror = end;
    audio.play().catch(end);
  });
}
