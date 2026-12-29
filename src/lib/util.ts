export function errMsg(e: unknown, fallback = 'Something went wrong. Try again.'): string {
  const anyE = e as { response?: { data?: { error?: string; message?: string } }; data?: { error?: string }; message?: string };
  const fromResponse = anyE && anyE.response && anyE.response.data && (anyE.response.data.error || anyE.response.data.message);
  if (fromResponse) return String(fromResponse);
  if (anyE && anyE.data && anyE.data.error) return String(anyE.data.error);
  if (anyE && anyE.message && !/status code|network/i.test(anyE.message)) return anyE.message;
  return fallback;
}

export function naira(n: number): string {
  return '₦' + Math.round(n).toLocaleString('en-NG');
}

export function minutes(total: number): string {
  if (total < 60) return total + ' min';
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

export function fmtDate(ts: number | string): string {
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts + (ts.length === 10 ? 'T00:00:00' : ''));
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function uid(prefix = 'x'): string {
  return prefix + Math.random().toString(36).slice(2, 9);
}

export const SIGN_LANGUAGES = [
  'Nigerian Sign Language',
  'American Sign Language',
  'British Sign Language',
  'Ghanaian Sign Language',
  'Kenyan Sign Language',
  'South African Sign Language',
  'International Sign'
];

export const SPECIALTIES = ['Education', 'Medical', 'Legal', 'Conference', 'Corporate', 'Government', 'Media', 'Religious', 'Community'];

export const CATEGORIES = ['Digital skills', 'Entrepreneurship', 'Rights and advocacy', 'Health', 'Sign language', 'Career', 'Finance', 'Technology', 'General'];

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const COVERS = [
  'linear-gradient(135deg, #4415c8 0%, #6029f5 55%, #04bbb1 130%)',
  'linear-gradient(135deg, #0a0f33 0%, #2b1f8f 60%, #6029f5 120%)',
  'linear-gradient(135deg, #005c55 0%, #04bbb1 70%, #6029f5 140%)',
  'linear-gradient(135deg, #1b1464 0%, #4415c8 60%, #04bbb1 140%)'
];

export function coverFor(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return COVERS[h % COVERS.length];
}

export function roleLabel(r: string): string {
  if (r === 'LEARNER') return 'Learner';
  if (r === 'ORGANIZATION') return 'Organization';
  if (r === 'INTERPRETER') return 'Interpreter';
  return r;
}

export function statusLabel(s: string): string {
  const map: Record<string, string> = {
    STARTED: 'In progress',
    WAITLIST: 'Waitlist',
    COMPLETED: 'Content finished',
    CERTIFIED: 'Certified',
    WITHDRAWN: 'Left course',
    pending: 'Waiting for reply',
    accepted: 'Confirmed',
    declined: 'Declined',
    completed: 'Completed',
    cancelled: 'Cancelled'
  };
  return map[s] || s;
}

export const BADGE_TITLES: Record<string, string> = {
  'first-lesson': 'First lesson',
  'first-check': 'Checked in',
  'perfect-check': 'Clean sweep',
  certified: 'Certified',
  'streak-3': 'Three day run',
  'streak-7': 'Week strong',
  fingerspeller: 'Fingerspeller',
  lexicon: 'Word collector',
  voice: 'Class voice',
  reviewer: 'Reviewer'
};
