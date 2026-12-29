import { useState } from 'react';
import { correctSegment } from '../lib/signspeak';
import { errMsg } from '../lib/util';

/** Lets the signer correct what IRIS 5 wrote. The correction also goes to Sign-Speak as feedback. */
export default function FixLine({ id, text, onFixed }: { id: string; text: string; onFixed: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(text);
  const [note, setNote] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (!v || v === text) return setOpen(false);
    onFixed(v);
    setOpen(false);
    if (!id) return;
    try {
      await correctSegment(id, v);
      setNote('Corrected. Sign-Speak received your fix.');
    } catch (err) {
      setNote(errMsg(err, 'Corrected here only.'));
    }
  };

  if (!open) {
    return (
      <span className="flex items-center gap-2">
        <button className="linkish" onClick={() => { setValue(text); setOpen(true); }}>Fix this</button>
        {note && <span className="hint" role="status">{note}</span>}
      </span>
    );
  }
  return (
    <form className="flex flex-wrap gap-2 items-end" onSubmit={save} style={{ width: '100%' }}>
      <label className="field" style={{ flex: '1 1 220px' }}>
        <span>What was signed</span>
        <input className="input" value={value} onChange={(e) => setValue(e.target.value)} maxLength={400} autoFocus />
      </label>
      <button className="btn btn-primary btn-sm">Save</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}
