import { useState } from 'react';
import type { Question } from '../lib/types';

export interface QuizResult {
  score: number;
  results?: { id: string; chosen: number; correctIndex: number; right: boolean }[];
}

/**
 * Runs a set of multiple choice questions. When `reveal` results come back, each option
 * shows right or wrong. Final evaluations pass no results, so nothing is revealed.
 */
export default function Quiz({
  questions,
  onSubmit,
  submitLabel = 'Submit answers',
  result,
  busy
}: {
  questions: Question[];
  onSubmit: (answers: Record<string, number>) => void;
  submitLabel?: string;
  result?: QuizResult | null;
  busy?: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [missing, setMissing] = useState(false);
  const locked = !!result;
  const byId: Record<string, { chosen: number; correctIndex: number; right: boolean }> = {};
  (result?.results || []).forEach((r) => (byId[r.id] = r));

  const submit = () => {
    const left = questions.filter((q) => answers[q.id] === undefined).length;
    if (left) {
      setMissing(true);
      const first = questions.find((q) => answers[q.id] === undefined);
      if (first) document.getElementById('q-' + first.id)?.focus();
      return;
    }
    setMissing(false);
    onSubmit(answers);
  };

  return (
    <div className="flex flex-col gap-6">
      {questions.map((q, i) => {
        const r = byId[q.id];
        return (
          <fieldset key={q.id} id={'q-' + q.id} tabIndex={-1} className="flex flex-col gap-2" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="font-bold mb-2" style={{ fontSize: '1.08rem' }}>
              <span className="mono muted" style={{ fontSize: '0.85rem', marginRight: 8 }}>Q{i + 1}</span>
              {q.question}
            </legend>
            {q.options.map((opt, oi) => {
              const chosen = answers[q.id] === oi;
              let cls = 'q-option' + (chosen ? ' sel' : '');
              if (r) {
                if (oi === r.correctIndex) cls = 'q-option right';
                else if (oi === r.chosen && !r.right) cls = 'q-option wrong';
              }
              return (
                <label key={oi} className={cls}>
                  <input
                    type="radio"
                    name={'q-' + q.id}
                    checked={chosen}
                    disabled={locked}
                    onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                  />
                  <span className="flex-1">{opt}</span>
                  {r && oi === r.correctIndex && <span className="chip chip-ok">Right answer</span>}
                  {r && oi === r.chosen && !r.right && <span className="chip chip-danger">Your answer</span>}
                </label>
              );
            })}
          </fieldset>
        );
      })}
      {missing && <p className="alert" role="alert">Answer every question before you submit.</p>}
      {!locked && (
        <button className="btn btn-primary self-start" onClick={submit} disabled={busy}>
          {busy ? 'Checking' : submitLabel}
        </button>
      )}
    </div>
  );
}
