import { useSession } from '../lib/session';

export default function Access() {
  const { settings, updateSettings, notify } = useSession();
  const scales = [
    { v: 1, label: 'Standard' },
    { v: 1.15, label: 'Larger' },
    { v: 1.3, label: 'Largest' }
  ];

  return (
    <div className="wrap py-8" style={{ maxWidth: 760 }}>
      <span className="eyebrow">Access settings</span>
      <h1 className="page-title">Make EdeafyX fit you</h1>
      <p className="muted">Changes apply at once and stay on this device.</p>

      <div className="flex flex-col gap-5 mt-6">
        <section className="card pad">
          <h2 className="section-title">Text size</h2>
          <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Text size">
            {scales.map((s) => (
              <button key={s.v} role="radio" aria-checked={settings.scale === s.v} className={'btn ' + (settings.scale === s.v ? 'btn-primary' : 'btn-ghost')} onClick={() => updateSettings({ scale: s.v })}>
                {s.label}
              </button>
            ))}
          </div>
        </section>

        <section className="card pad">
          <h2 className="section-title">Contrast</h2>
          <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Contrast">
            <button role="radio" aria-checked={settings.contrast === 'normal'} className={'btn ' + (settings.contrast === 'normal' ? 'btn-primary' : 'btn-ghost')} onClick={() => updateSettings({ contrast: 'normal' })}>Brand colours</button>
            <button role="radio" aria-checked={settings.contrast === 'high'} className={'btn ' + (settings.contrast === 'high' ? 'btn-primary' : 'btn-ghost')} onClick={() => updateSettings({ contrast: 'high' })}>High contrast</button>
          </div>
        </section>

        <section className="card pad">
          <h2 className="section-title">Signed video</h2>
          <p className="muted" style={{ marginTop: -6 }}>A larger signer makes handshapes and facial grammar easier to read.</p>
          <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Signer size">
            {(['s', 'm', 'l'] as const).map((sz) => (
              <button key={sz} role="radio" aria-checked={settings.signer === sz} className={'btn ' + (settings.signer === sz ? 'btn-primary' : 'btn-ghost')} onClick={() => updateSettings({ signer: sz })}>
                {sz === 's' ? 'Small signer' : sz === 'm' ? 'Medium signer' : 'Large signer'}
              </button>
            ))}
          </div>
          <label className="check mt-4"><input type="checkbox" checked={settings.captions} onChange={(e) => updateSettings({ captions: e.target.checked })} /> Show the caption bar under videos</label>
        </section>

        <section className="card pad">
          <h2 className="section-title">Alerts and motion</h2>
          <label className="check"><input type="checkbox" checked={settings.flash} onChange={(e) => updateSettings({ flash: e.target.checked })} /> Flash the screen edge when a message appears</label>
          <label className="check mt-3"><input type="checkbox" checked={settings.motion === 'reduce'} onChange={(e) => updateSettings({ motion: e.target.checked ? 'reduce' : 'auto' })} /> Reduce motion</label>
          <button className="btn btn-ghost mt-4" onClick={() => notify('This is how alerts look on EdeafyX.', 'info')}>Show a test alert</button>
        </section>
      </div>
    </div>
  );
}
