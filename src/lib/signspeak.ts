import { api } from '@appdeploy/client';

/*
 * Sign-Speak in the browser. Every job goes through the EdeafyX server (backend/signspeak.ts),
 * which holds the API key. No key is ever sent to the page. Only a live call talks to
 * Sign-Speak directly, with a client secret that opens one call and expires in a minute.
 */

export const API = 'https://api.sign-speak.com/v1';

/** Each IRIS 5 size has one job in EdeafyX. */
export const IRIS = {
  interim: 'iris.5.glimpse', // fastest: words appear while the person is still signing
  live: 'iris.5.glance', // real-time default: locks the live caption
  practice: 'iris.5.view', // checks a recorded practice sentence
  captions: 'iris.5.gaze' // most accurate on longer video: writes caption files
} as const;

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
  if (code === 'no_key' || code === 'invalid_api_key' || code === 'missing_api_key') return 'The signing service is not set up on this site yet.';
  if (code === 'insufficient_credits' || code === 'quota_exceeded' || code === 'account_suspended') return 'The signing service has used up its allowance for now. Try again later.';
  if (code === 'too_many_waiting') return 'Many people are signing right now. Try again in a few minutes.';
  if (code === 'unsupported_media') return 'This file could not be read as a video. Try an MP4, MOV or WebM file.';
  if (code === 'payload_too_large') return 'This video is too large. Choose a shorter one.';
  if (status === 429 || status === 503) return 'The signing service is busy. Try again in a minute.';
  if (status === 0) return 'Could not reach the signing service. Check your connection and try again.';
  return raw || 'The signing service could not do that. Try again.';
}

/* Transport ------------------------------------------------------------ */

const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = window.setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      window.clearTimeout(t);
      reject(new DOMException('Stopped', 'AbortError'));
    });
  });

type Method = 'get' | 'post' | 'delete';

/** One request to the EdeafyX server. Busy replies are tried again twice. */
export async function ask<T>(method: Method, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    let data: { refused?: { code: string; status: number; message: string } } & Record<string, unknown>;
    try {
      data = (await (method === 'post' ? api.post('/api/ss/' + path, body) : api[method]('/api/ss/' + path))).data;
    } catch (e) {
      const r = (e as { response?: { status?: number; data?: { error?: string; message?: string } } }).response;
      const status = r?.status || 0;
      throw new SignSpeakError((status === 429 && (r?.data?.error || r?.data?.message)) || friendly('', status, r?.data?.error || r?.data?.message || ''), status === 429 ? 'limit' : '', status);
    }
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    const no = data && data.refused;
    if (!no) return data as T;
    if ((no.code === 'rate_limited' || no.status === 500 || no.status === 503) && no.code !== 'no_key' && attempt < 2) {
      await pause(1500 * (attempt + 1), signal);
      continue;
    }
    throw new SignSpeakError(friendly(no.code, no.status, no.message), no.code, no.status);
  }
}

/** Follows a background job until it ends. */
async function follow<T extends Job>(kind: 'read' | 'sign', first: T, signal?: AbortSignal, onStatus?: (s: JobStatus) => void): Promise<T> {
  const t0 = performance.now();
  let job = first;
  for (let n = 0; ; n++) {
    onStatus?.(job.status);
    if (job.status === 'completed') return job;
    if (job.status === 'failed' || job.status === 'canceled') {
      throw new SignSpeakError(friendly(job.error?.code || '', 422, job.error?.message || ''), job.error?.code || job.status, 422);
    }
    if (performance.now() - t0 > 10 * 60 * 1000) throw new SignSpeakError('This is taking too long. Try a shorter video.', 'timeout', 408);
    await pause(n < 12 ? 1000 : 2500, signal);
    job = await ask<T>('get', kind + '/' + job.id, undefined, signal);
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

const PART_BYTES = 3e6;
/** The largest video the server can pass on. */
export const MAX_VIDEO_MB = 40;

const mimeOf = (b: Blob) => (b.type || 'video/webm').split(';')[0];

/** Sends a video in parts and returns the id Sign-Speak gave it. */
async function upload(video: Blob, signal?: AbortSignal): Promise<{ id: string; status: string }> {
  const id = Date.now() + '-' + crypto.randomUUID();
  const parts = Math.ceil(video.size / PART_BYTES);
  for (let n = 0; n < parts; n++) {
    await ask('post', 'part', { id, n, data: await blobToBase64(video.slice(n * PART_BYTES, (n + 1) * PART_BYTES)) }, signal);
  }
  return ask('post', 'file', { id, parts, mime: mimeOf(video) }, signal);
}

/** Checks a short practice clip with IRIS 5 View. */
export async function translateClip(clip: Blob, signal?: AbortSignal, onStatus?: (s: JobStatus) => void): Promise<Translation> {
  if (clip.size > PART_BYTES) return readFile(clip, 'practice', signal, undefined, onStatus);
  const job = await ask<Translation>('post', 'read', { kind: 'practice', data: await blobToBase64(clip), mime: mimeOf(clip) }, signal);
  return follow<Translation>('read', job, signal, onStatus);
}

/** Uploads a video, reads it, then deletes it from Sign-Speak. */
async function readFile(video: Blob, kind: 'practice' | 'captions', signal?: AbortSignal, onStage?: (s: 'uploading' | 'reading' | 'captioning') => void, onStatus?: (s: JobStatus) => void): Promise<Translation> {
  onStage?.('uploading');
  let f = await upload(video, signal);
  try {
    onStage?.('reading');
    for (let n = 0; f.status === 'processing' && n < 120; n++) {
      await pause(1000, signal);
      f = await ask('get', 'file/' + f.id, undefined, signal);
    }
    if (f.status !== 'ready') throw new SignSpeakError(friendly('unsupported_media', 422, ''), 'unsupported_media', 422);
    onStage?.('captioning');
    const job = await ask<Translation>('post', 'read', { kind, file: f.id }, signal);
    return await follow<Translation>('read', job, signal, onStatus);
  } finally {
    // The text is all we need, so the video does not stay behind.
    ask('delete', 'file/' + f.id).catch(() => undefined);
  }
}

/** Timed English captions for a signed video, with IRIS 5 Gaze. */
export function captionVideo(file: File, signal?: AbortSignal, onStage?: (s: 'uploading' | 'reading' | 'captioning') => void): Promise<Translation> {
  return readFile(file, 'captions', signal, onStage);
}

/** Sends a signer's correction back to Sign-Speak. */
export function correctSegment(segmentId: string, correction: string): Promise<unknown> {
  return ask('post', 'fix', { segment: segmentId, correction });
}

/* English to signing ----------------------------------------------------- */

const clips = new Map<string, Promise<string>>();

async function clipUrl(text: string, avatar: string, onStatus?: (s: JobStatus) => void): Promise<string> {
  const g = await follow<Generation>('sign', await ask<Generation>('post', 'sign', { text, avatar }), undefined, onStatus);
  if (!g.output?.url) throw new SignSpeakError('The signing video is not ready. Try again.', 'no_output', 502);
  return g.output.url;
}

/** A playable signing clip for one sentence. The server makes it once and then reuses it. */
export function signingClip(text: string, avatar: string, onStatus?: (s: JobStatus) => void): Promise<string> {
  const clean = text.replace(/\s+/g, ' ').trim();
  const k = avatar + '|' + clean;
  let p = clips.get(k);
  if (!p) {
    p = clipUrl(clean, avatar, onStatus);
    clips.set(k, p);
    // The link to a clip stops working after an hour, so ask for a fresh one before that.
    p.then(() => window.setTimeout(() => clips.delete(k), 50 * 60 * 1000), () => clips.delete(k));
  }
  return p;
}

/* Voice ------------------------------------------------------------------- */

export async function speak(text: string, voice: 'default-female' | 'default-male' = 'default-female'): Promise<Blob> {
  const { mime, data } = await ask<{ mime: string; data: string }>('post', 'speech', { text, voice });
  const raw = atob(data);
  return new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))], { type: mime });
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
