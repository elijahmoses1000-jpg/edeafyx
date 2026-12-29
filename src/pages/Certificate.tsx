import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { Printer, Share2, ShieldCheck } from 'lucide-react';
import type { Certificate as Cert } from '../lib/types';
import { useSession } from '../lib/session';
import { Loading, LogoLockup, Wordmark } from '../components/ui';
import { errMsg, fmtDate } from '../lib/util';

export default function Certificate() {
  const { id = '' } = useParams();
  const s = useSession();
  const [cert, setCert] = useState<Cert | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api
      .get('/api/certificates/' + id)
      .then(({ data }) => setCert(data.certificate))
      .catch((e) => setErr(errMsg(e, 'No certificate matches this code.')));
  }, [id]);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: 'EdeafyX certificate', url });
      else {
        await navigator.clipboard.writeText(url);
        s.notify('Link copied.', 'ok');
      }
    } catch {
      /* share cancelled */
    }
  };

  if (err) return <div className="wrap py-10" style={{ maxWidth: 720 }}><p className="alert alert-danger">{err}</p><Link to="/verify" className="inline-block mt-4">Check another code</Link></div>;
  if (!cert) return <Loading label="Checking certificate" />;

  return (
    <div className="wrap py-8" style={{ maxWidth: 900 }}>
      <div className="flex flex-wrap gap-3 justify-between items-center mb-5 no-print">
        <span className="chip chip-ok"><ShieldCheck size={16} aria-hidden="true" /> Verified by EdeafyX</span>
        <div className="flex gap-2">
          <button className="btn btn-ghost btn-sm" onClick={share}><Share2 size={16} aria-hidden="true" /> Share</button>
          <button className="btn btn-primary btn-sm" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> Print or save PDF</button>
        </div>
      </div>
      <article className="cert print-page" aria-label="Certificate of completion">
        <LogoLockup size={64} />
        <p className="eyebrow mt-4">Certificate of completion</p>
        <p className="muted mt-4">This certifies that</p>
        <p className="name">{cert.learnerName}</p>
        <p className="muted">passed the final evaluation of</p>
        <p className="font-bold" style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', margin: '8px 0' }}>{cert.courseTitle}</p>
        <p className="muted">delivered in sign by {cert.orgName}, with a score of {cert.score} percent.</p>
        <div className="grid gap-6 mt-10 md:grid-cols-3 text-left" style={{ borderTop: '1px solid var(--line)', paddingTop: 20 }}>
          <div><div className="eyebrow">Issued</div><div className="font-bold">{fmtDate(cert.issuedAt)}</div></div>
          <div><div className="eyebrow">Certificate code</div><div className="font-bold mono" style={{ wordBreak: 'break-all' }}>{cert.id}</div></div>
          <div><div className="eyebrow">Platform</div><div className="font-bold"><Wordmark /></div></div>
        </div>
      </article>
    </div>
  );
}

export function Verify() {
  const [code, setCode] = useState('');
  const nav = useNavigate();
  return (
    <div className="wrap py-10" style={{ maxWidth: 640 }}>
      <span className="eyebrow">Certificates</span>
      <h1 className="page-title">Check a certificate</h1>
      <p className="muted">Enter the code printed on an EdeafyX certificate to confirm it is real.</p>
      <form
        className="card pad mt-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) nav('/certificate/' + encodeURIComponent(code.trim()));
        }}
      >
        <label className="field">
          <span>Certificate code</span>
          <input className="input mono" value={code} onChange={(e) => setCode(e.target.value)} required />
        </label>
        <button className="btn btn-primary self-start">Check code</button>
      </form>
    </div>
  );
}
