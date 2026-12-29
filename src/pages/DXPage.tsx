import { DXChat } from '../components/DX';

export default function DXPage() {
  return (
    <div className="wrap py-8">
      <span className="eyebrow">DX assistant</span>
      <h1 className="page-title">Ask DX anything</h1>
      <p className="muted" style={{ maxWidth: '62ch' }}>
        DX knows EdeafyX, Deaf access and your rights. Write in English, Yoruba, Hausa, Igbo, Pidgin, French or any other language, and DX replies in the same language with signs to learn.
      </p>
      <div className="mt-5" style={{ maxWidth: 760 }}>
        <DXChat embedded />
      </div>
    </div>
  );
}
