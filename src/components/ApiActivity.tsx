import { useSyncExternalStore } from 'react';
import { getCalls, watchCalls } from '../lib/signspeak';

/** Every Sign-Speak call this browser made, with its real status, time and request id. */
export default function ApiActivity({ open = false }: { open?: boolean }) {
  const calls = useSyncExternalStore(watchCalls, getCalls);
  return (
    <details className="card pad api-activity" open={open}>
      <summary className="font-bold cursor-pointer">Sign-Speak API activity ({calls.length})</summary>
      {calls.length === 0 ? (
        <p className="hint mt-3" style={{ marginBottom: 0 }}>Calls appear here as you use the page.</p>
      ) : (
        <div className="table-wrap mt-3">
          <table className="data">
            <thead>
              <tr><th>Call</th><th>Detail</th><th>Status</th><th>Time</th><th>Request id</th></tr>
            </thead>
            <tbody>
              {calls.slice(0, 14).map((c) => (
                <tr key={c.id}>
                  <td className="mono"><strong>{c.method}</strong> {c.path}</td>
                  <td>{c.note}</td>
                  <td className="mono">{c.status}</td>
                  <td className="num">{c.ms ? (c.ms / 1000).toFixed(1) + ' s' : ''}</td>
                  <td className="mono" title={c.requestId}>{c.requestId.slice(0, 14)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
