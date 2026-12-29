// Word level ASL dictionary built from the WLASL research index (2,000 glosses).
// We link to each public source rather than copying any video.

export interface SignSource {
  kind: 'video' | 'youtube';
  url: string;
  site: string;
  page: string;
  start?: number;
  end?: number;
}

const HOSTS: Record<string, { base: string; site: string; page: string }> = {
  S: { base: 'https://media.spreadthesign.com/video/mp4/', site: 'Spread The Sign', page: 'https://www.spreadthesign.com' },
  A: { base: 'https://s3-us-west-1.amazonaws.com/files.startasl.com/asldictionary/', site: 'Start ASL', page: 'https://www.startasl.com' },
  D: { base: 'https://media.asldeafined.com/vocabulary/', site: 'ASL Deafined', page: 'https://www.asldeafined.com' },
  K: { base: 'https://signstock.blob.core.windows.net/signschool/videos/', site: 'SignSchool', page: 'https://www.signschool.com' },
  V: { base: 'https://www.signingsavvy.com/signs/mp4/', site: 'Signing Savvy', page: 'https://www.signingsavvy.com' },
  H: { base: 'https://www.handspeak.com/word/', site: 'Handspeak', page: 'https://www.handspeak.com' },
  Y: { base: 'https://aslsignbank.haskins.yale.edu/dictionary/protected_media/glossvideo/ASL/', site: 'ASL Signbank', page: 'https://aslsignbank.haskins.yale.edu' }
};

let index: Record<string, string[]> | null = null;
let loading: Promise<Record<string, string[]>> | null = null;

export function loadSigns(): Promise<Record<string, string[]>> {
  if (index) return Promise.resolve(index);
  if (!loading) {
    loading = Promise.all([import('../data/signs-a.json'), import('../data/signs-b.json')]).then(([a, b]) => {
      index = { ...(a.default as Record<string, string[]>), ...(b.default as Record<string, string[]>) };
      return index;
    });
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

export function decode(code: string): SignSource | null {
  const k = code.charAt(0);
  const rest = code.slice(1);
  if (k === 'T') {
    const [id, s, e] = rest.split('.');
    const start = parseInt(s, 10) || 0;
    const end = parseInt(e, 10) || 0;
    return {
      kind: 'youtube',
      url: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&mute=1&playsinline=1&rel=0&start=' + start + (end > start ? '&end=' + end : ''),
      site: 'YouTube',
      page: 'https://www.youtube.com/watch?v=' + id,
      start,
      end
    };
  }
  const h = HOSTS[k];
  if (!h) return null;
  return { kind: 'video', url: h.base + rest, site: h.site, page: h.page };
}

export function sourcesFor(word: string): SignSource[] {
  if (!index) return [];
  const codes = index[word] || [];
  return codes.map(decode).filter((s): s is SignSource => !!s);
}

export function normalizeWord(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z' ]/g, '').replace(/'/g, '').trim();
}

/** Finds the dictionary entry for a word, trying simple English endings when needed. */
export function lookup(raw: string): string | null {
  if (!index) return null;
  const w = normalizeWord(raw);
  if (!w) return null;
  if (index[w]) return w;
  const tries = [
    w.replace(/ies$/, 'y'),
    w.replace(/es$/, ''),
    w.replace(/s$/, ''),
    w.replace(/ing$/, ''),
    w.replace(/ing$/, 'e'),
    w.replace(/ed$/, ''),
    w.replace(/ed$/, 'e'),
    w.replace(/d$/, '')
  ];
  for (const t of tries) if (t && t !== w && index[t]) return t;
  return null;
}

export function search(raw: string, max = 60): string[] {
  if (!index) return [];
  const q = normalizeWord(raw);
  const words = Object.keys(index);
  if (!q) return words.sort().slice(0, max);
  const exact = words.filter((w) => w === q);
  const starts = words.filter((w) => w !== q && w.startsWith(q)).sort();
  const inside = words.filter((w) => !w.startsWith(q) && w.includes(q)).sort();
  return [...exact, ...starts, ...inside].slice(0, max);
}

export function wordCount(): number {
  return index ? Object.keys(index).length : 0;
}

export interface Token {
  text: string;
  sign: string | null;
}

/** Splits a sentence into sign tokens. Words without a dictionary sign get fingerspelled. */
export function toSignTokens(sentence: string): Token[] {
  const words = sentence
    .replace(/[^A-Za-z' ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const out: Token[] = [];
  for (let i = 0; i < words.length; i++) {
    const pair = i + 1 < words.length ? lookup(words[i] + ' ' + words[i + 1]) : null;
    if (pair) {
      out.push({ text: words[i] + ' ' + words[i + 1], sign: pair });
      i += 1;
      continue;
    }
    out.push({ text: words[i], sign: lookup(words[i]) });
  }
  return out;
}
