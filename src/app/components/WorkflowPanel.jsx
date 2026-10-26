"use client";
import { Database, FolderSearch, History, Network, Save } from 'lucide-react';

export default function WorkflowPanel({
  repositoryPath,
  setRepositoryPath,
  n8nWebhookUrl,
  setN8nWebhookUrl,
  onAnalyzeLocal,
  onSaveN8n,
  analyzing,
  history
}) {
  return (
    <section id="local-workflow" className="glass-panel slide-up" style={{ padding: '1.5rem', marginBottom: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.15rem' }}>
            <FolderSearch size={20} color="#67e8f9" /> Local repository workflow
          </h2>
          <p style={{ margin: '0.45rem 0 0', color: '#94a3b8', fontSize: '0.85rem', lineHeight: 1.5 }}>
            The app reads the folder from this computer, including source, configuration, tests, and documentation. Dependencies and build output are skipped.
          </p>
        </div>
        <span style={{ color: '#86efac', fontSize: '0.75rem', border: '1px solid rgba(134,239,172,0.25)', padding: '0.4rem 0.65rem', borderRadius: '999px' }}>
          <Database size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} /> SQLite on this PC
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '0.75rem', marginTop: '1.25rem' }}>
        <input
          value={repositoryPath}
          onChange={(event) => setRepositoryPath(event.target.value)}
          placeholder="C:\\Users\\Teacher\\Documents\\student-project"
          aria-label="Local repository folder path"
          style={{ width: '100%', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(15,23,42,0.7)', color: 'white', boxSizing: 'border-box' }}
        />
        <button onClick={onAnalyzeLocal} disabled={analyzing || !repositoryPath.trim()} className="click-effect" style={{ border: 0, borderRadius: '10px', padding: '0 1rem', background: '#67e8f9', color: '#082f49', fontWeight: 700, cursor: analyzing || !repositoryPath.trim() ? 'not-allowed' : 'pointer', opacity: analyzing || !repositoryPath.trim() ? 0.6 : 1 }}>
          {analyzing ? 'Scanning...' : 'Scan and grade'}
        </button>
      </div>

      <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.07)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#f8fafc', fontSize: '0.9rem', fontWeight: 700 }}><Network size={16} color="#fbbf24" /> n8n automation</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '0.75rem', marginTop: '0.65rem' }}>
          <input
            value={n8nWebhookUrl}
            onChange={(event) => setN8nWebhookUrl(event.target.value)}
            placeholder="https://n8n.example.com/webhook/assessment-complete"
            aria-label="n8n webhook URL"
            style={{ width: '100%', padding: '0.75rem 0.9rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(15,23,42,0.7)', color: 'white', boxSizing: 'border-box' }}
          />
          <button onClick={onSaveN8n} className="click-effect" style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', border: '1px solid rgba(251,191,36,0.35)', borderRadius: '10px', padding: '0 0.9rem', background: 'rgba(251,191,36,0.1)', color: '#fde68a', cursor: 'pointer' }}><Save size={15} /> Save</button>
        </div>
        <p style={{ margin: '0.5rem 0 0', color: '#64748b', fontSize: '0.75rem' }}>
          Completed local scans POST <code>/api/n8n/webhook</code> payloads to this URL. n8n can start scans with POST <code>/api/n8n/webhook</code> using <code>repositoryPath</code> and <code>userTask</code>.
        </p>
      </div>

      <div style={{ marginTop: '1.25rem' }}>
        <h3 style={{ margin: '0 0 0.7rem', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}><History size={16} color="#c084fc" /> Recent evaluations</h3>
        {history.length === 0 ? <p style={{ color: '#64748b', fontSize: '0.8rem', margin: 0 }}>No saved evaluations yet.</p> : (
          <div style={{ display: 'grid', gap: '0.45rem' }}>
            {history.slice(0, 5).map((item) => (
              <div key={item.id} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.75rem', alignItems: 'center', padding: '0.65rem 0.75rem', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', fontSize: '0.78rem' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#cbd5e1' }}>{item.repository}</span>
                <span style={{ color: item.grade === 'F' ? '#fda4af' : '#86efac', fontWeight: 700 }}>{item.score}/100 · {item.grade}</span>
                <span style={{ color: '#64748b' }}>{item.source}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
