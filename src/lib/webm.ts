/*
 * MediaRecorder writes WebM without a duration, because it does not know the length when it
 * writes the header. Sign-Speak then answers "Could not measure the duration of the file".
 * This writes the length into the header, so browsers that only record WebM work too.
 */

/** Reads an EBML size at p: [value, bytes used]. */
function size(b: Uint8Array, p: number): [number, number] {
  let n = 1;
  while (n <= 8 && !(b[p] & (0x80 >> (n - 1)))) n++;
  let v = b[p] & (0xff >> n);
  for (let i = 1; i < n; i++) v = v * 256 + b[p + i];
  return [v, n];
}

function find(b: Uint8Array, id: number[], from: number, to: number): number {
  for (let i = from; i <= to - id.length; i++) if (id.every((x, k) => b[i + k] === x)) return i;
  return -1;
}

export async function withDuration(clip: Blob, ms: number): Promise<Blob> {
  if (!clip.type.includes('webm')) return clip;
  const b = new Uint8Array(await clip.arrayBuffer());
  const info = find(b, [0x15, 0x49, 0xa9, 0x66], 0, Math.min(b.length, 4096));
  if (info < 0) return clip;
  const [len, used] = size(b, info + 4);
  const start = info + 4 + used;
  if (start + len > b.length) return clip;

  // Walk the Info children and drop any duration already there.
  const keep: Uint8Array[] = [];
  let scale = 1000000;
  for (let p = start; p < start + len; ) {
    let idBytes = 1;
    while (idBytes < 4 && !(b[p] & (0x80 >> (idBytes - 1)))) idBytes++;
    const [n, s] = size(b, p + idBytes);
    const next = p + idBytes + s + n;
    if (b[p] === 0x2a && b[p + 1] === 0xd7 && b[p + 2] === 0xb1) scale = b.slice(next - n, next).reduce((v, x) => v * 256 + x, 0);
    if (!(b[p] === 0x44 && b[p + 1] === 0x89)) keep.push(b.slice(p, next));
    p = next;
  }
  const dur = new Uint8Array(11);
  dur.set([0x44, 0x89, 0x88]);
  new DataView(dur.buffer).setFloat64(3, (ms * 1e6) / scale);
  keep.push(dur);

  const total = keep.reduce((n, x) => n + x.length, 0);
  const head = new Uint8Array(8);
  new DataView(head.buffer).setUint32(4, total);
  head[0] = 0x01;
  return new Blob([b.slice(0, info + 4), head, ...keep, b.slice(start + len)] as BlobPart[], { type: clip.type });
}
