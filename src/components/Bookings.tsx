import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Star } from 'lucide-react';
import type { Booking } from '../lib/types';
import { useSession } from '../lib/session';
import { Empty, Loading, Modal } from './ui';
import { errMsg, fmtDate, naira, roleLabel, statusLabel } from '../lib/util';

const TONE: Record<string, string> = {
  pending: 'chip-amber',
  accepted: 'chip-teal',
  completed: 'chip-ok',
  declined: 'chip-danger',
  cancelled: 'chip-line'
};

export default function Bookings({ side, title }: { side: 'interpreter' | 'requester'; title: string }) {
  const s = useSession();
  const [list, setList] = useState<Booking[] | null>(null);
  const [err, setErr] = useState('');
  const [rating, setRating] = useState<Booking | null>(null);

  const load = useCallback(() => {
    api
      .get('/api/my/bookings')
      .then(({ data }) => setList((data.bookings || []).filter((b: Booking) => b.side === side)))
      .catch((e) => {
        setErr(errMsg(e, 'Could not load bookings.'));
        setList([]);
      });
  }, [side]);

  useEffect(() => load(), [load]);

  const change = async (b: Booking, status: string, msg: string) => {
    try {
      await api.post('/api/bookings/' + b.id + '/status', { status });
      s.notify(msg, 'ok');
      load();
    } catch (e) {
      s.notify(errMsg(e), 'error');
    }
  };

  return (
    <section aria-labelledby={'bk-' + side}>
      <h2 id={'bk-' + side} className="section-title">{title}</h2>
      {list === null ? (
        <Loading label="Loading bookings" />
      ) : err ? (
        <p className="alert alert-danger">{err}</p>
      ) : list.length === 0 ? (
        side === 'interpreter' ? (
          <Empty title="No booking requests yet">Requests from organizations and learners show here. A full profile with certifications ranks higher.</Empty>
        ) : (
          <Empty title="You have not booked an interpreter" action={<Link to="/interpreters" className="btn btn-primary">Find an interpreter</Link>} />
        )
      ) : (
        <div className="flex flex-col gap-3">
          {list.map((b) => (
            <article key={b.id} className="card pad flex flex-col md:flex-row gap-4 md:items-center">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap gap-2 items-center">
                  <span className={'chip ' + (TONE[b.status] || 'chip-line')}>{statusLabel(b.status)}</span>
                  <span className="chip chip-line">{b.mode === 'remote' ? 'Remote' : 'On site'}</span>
                  <span className="mono muted" style={{ fontSize: '0.85rem' }}>{fmtDate(b.date)}{b.startTime ? ' at ' + b.startTime : ''} · {b.hours} h</span>
                </div>
                <h3 className="font-bold mt-2" style={{ fontSize: '1.05rem', margin: '8px 0 2px' }}>{b.topic}</h3>
                <p className="muted" style={{ margin: 0 }}>
                  {side === 'interpreter' ? 'From ' + b.requesterName + ' (' + roleLabel(b.requesterRole) + ')' : 'With ' + b.interpreterName}
                  {b.location ? ' · ' + b.location : ''}
                </p>
                {b.notes && <p style={{ margin: '6px 0 0', fontSize: '0.95rem' }}>{b.notes}</p>}
                {b.stars > 0 && <p className="mt-1 font-bold">Rated {b.stars} of 5{b.review ? ': ' + b.review : ''}</p>}
              </div>
              <div className="flex flex-col items-start md:items-end gap-2">
                <span className="mono font-bold">{naira(b.total)}</span>
                <div className="flex gap-2 flex-wrap">
                  {side === 'interpreter' && b.status === 'pending' && (
                    <>
                      <button className="btn btn-primary btn-sm" onClick={() => change(b, 'accepted', 'Booking confirmed.')}>Accept</button>
                      <button className="btn btn-danger btn-sm" onClick={() => change(b, 'declined', 'Booking declined.')}>Decline</button>
                    </>
                  )}
                  {side === 'interpreter' && b.status === 'accepted' && (
                    <button className="btn btn-teal btn-sm" onClick={() => change(b, 'completed', 'Session marked complete.')}>Mark complete</button>
                  )}
                  {side === 'requester' && (b.status === 'pending' || b.status === 'accepted') && (
                    <button className="btn btn-ghost btn-sm" onClick={() => change(b, 'cancelled', 'Booking cancelled.')}>Cancel request</button>
                  )}
                  {side === 'requester' && b.status === 'completed' && !b.stars && (
                    <button className="btn btn-primary btn-sm" onClick={() => setRating(b)}>Rate session</button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {rating && <RateModal b={rating} onClose={() => setRating(null)} onDone={load} />}
    </section>
  );
}

function RateModal({ b, onClose, onDone }: { b: Booking; onClose: () => void; onDone: () => void }) {
  const s = useSession();
  const [stars, setStars] = useState(5);
  const [review, setReview] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/api/bookings/' + b.id + '/rate', { stars, review });
      s.notify('Thanks. Your rating is on the profile.', 'ok');
      onDone();
      onClose();
    } catch (e2) {
      s.notify(errMsg(e2), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={'Rate ' + b.interpreterName.replace('Demo listing: ', '')} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <fieldset style={{ border: 0, padding: 0 }}>
          <legend className="label mb-2">Stars</legend>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} className={'btn btn-sm ' + (n <= stars ? 'btn-primary' : 'btn-ghost')} aria-pressed={n === stars} aria-label={n + ' star' + (n > 1 ? 's' : '')} onClick={() => setStars(n)}>
                <Star size={18} fill={n <= stars ? '#fff' : 'none'} aria-hidden="true" />
              </button>
            ))}
          </div>
        </fieldset>
        <label className="field"><span>Review (optional)</span><textarea className="textarea" value={review} onChange={(e) => setReview(e.target.value)} /></label>
        <button className="btn btn-primary self-start" disabled={busy}>Submit rating</button>
      </form>
    </Modal>
  );
}
