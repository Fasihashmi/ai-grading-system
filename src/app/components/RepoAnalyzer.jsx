"use client";
import { Search, FileCode, CheckCircle, Clock, Sliders, ShieldAlert, FileDown } from 'lucide-react';

export default function RepoAnalyzer({
  githubProfileUrl,
  setGithubProfileUrl,
  repositoryUrl,
  setRepositoryUrl,
  taskPrompt,
  setTaskPrompt,
  strictness,
  setStrictness,
  onAnalyze,
  analyzing,
  result
}) {
  const scoreSummary = result?.score || result?.grade === 'N/A' ? `${result.score ?? 0}/100` : 'Pending';
  const resultTone = result?.taskAvailable === false || result?.success === false ? '#fda4af' : '#86efac';
  const scan = result?.scan;
  const assessment = scan?.assessment;

  return (
    <div id="github-workflow" className="glass-panel slide-up delay-1" style={{ padding: '2rem', marginBottom: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Search size={20} color="#c084fc" />
          Student GitHub Validation
        </h2>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', color: '#c084fc', fontSize: '0.875rem', fontWeight: '600' }}>1. Task to check</label>
          <textarea
            value={taskPrompt}
            onChange={(e) => setTaskPrompt(e.target.value)}
            placeholder="Example: Check whether the final-year web app task is implemented and grade it."
            rows={3}
            style={{
              width: '100%', padding: '1rem', borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(15, 23, 42, 0.5)',
              color: 'white', outline: 'none', fontSize: '1rem', resize: 'vertical', boxSizing: 'border-box'
            }}
          />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', color: '#c084fc', fontSize: '0.875rem', fontWeight: '600' }}>2. Student GitHub profile URL</label>
          <input
            type="text"
            placeholder="https://github.com/student-name"
            value={githubProfileUrl}
            onChange={(e) => setGithubProfileUrl(e.target.value)}
            style={{
              width: '100%', padding: '1rem', borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(15, 23, 42, 0.5)',
              color: 'white', outline: 'none', fontSize: '1rem', boxSizing: 'border-box'
            }}
          />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', color: '#67e8f9', fontSize: '0.875rem', fontWeight: '600' }}>3. Repository URL (optional, recommended)</label>
          <input
            type="text"
            placeholder="https://github.com/student-name/project-name"
            value={repositoryUrl}
            onChange={(e) => setRepositoryUrl(e.target.value)}
            style={{
              width: '100%', padding: '1rem', borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(15, 23, 42, 0.5)',
              color: 'white', outline: 'none', fontSize: '1rem', boxSizing: 'border-box'
            }}
          />
          <span style={{ display: 'block', marginTop: '0.45rem', color: '#94a3b8', fontSize: '0.78rem' }}>
            Leave this blank to search the profile, or enter the exact repo for a precise repository check.
          </span>
        </div>
      </div>

      <div style={{ marginTop: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <button
          className="btn-glow click-effect primary-button is-analyzing"
          onClick={onAnalyze}
          disabled={analyzing || !githubProfileUrl.trim() || !taskPrompt.trim()}
          style={{
            padding: '1rem 2rem', borderRadius: '12px', border: 'none',
            background: 'linear-gradient(135deg, #0ea5e9, #9333ea)',
            color: 'white', cursor: analyzing || !githubProfileUrl.trim() || !taskPrompt.trim() ? 'not-allowed' : 'pointer', display: 'flex',
            alignItems: 'center', gap: '0.5rem', fontWeight: 'bold', fontSize: '1rem', opacity: analyzing || !githubProfileUrl.trim() || !taskPrompt.trim() ? 0.7 : 1
          }}
        >
          {analyzing ? <span className="loading-dots"><span /><span /><span /></span> : <ShieldAlert size={20} />}
          {analyzing ? 'Checking Student Repo...' : 'Validate Student Task'}
        </button>
      </div>

      {result?.summary && (
        <div className="analysis-sheen" style={{ marginTop: '1.25rem', padding: '1rem 1.1rem', borderRadius: '14px', border: `1px solid ${resultTone}55`, background: `${resultTone}12`, color: resultTone }}>
          <strong style={{ display: 'block', marginBottom: '0.35rem' }}>
            {result.success === false ? 'Repository validation stopped' : result.taskAvailable === false ? 'Task unavailable for grading' : 'Repository check complete'}
          </strong>
          <span style={{ color: '#e2e8f0', lineHeight: 1.55 }}>{result.summary}</span>
          {result.recommendation && <span style={{ display: 'block', marginTop: '0.55rem', color: '#cbd5e1', fontSize: '0.9rem' }}>{result.recommendation}</span>}
          {scan && (
            <>
              <div className="assessment-grid">
                {[
                  ['Structure', assessment?.structure],
                  ['Code quality', assessment?.codeQuality],
                  ['Implementation', assessment?.implementation],
                  ['Final product', assessment?.product]
                ].map(([label, value]) => <div key={label} className="assessment-score"><span>{label}</span><strong>{value ?? 0}/25</strong></div>)}
              </div>
              <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap', marginTop: '0.8rem', color: '#cbd5e1', fontSize: '0.78rem' }}>
                <span>{scan.analyzedFileCount} files opened and analyzed</span>
                <span>{scan.skippedFiles?.length ?? 0} skipped or excluded</span>
                <span>{scan.scanComplete ? 'Complete scan' : 'Safety limit reached'}</span>
              </div>
              {result.evaluationId && <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.8rem' }}>
                <a className="report-link" href={`/api/evaluations/${result.evaluationId}/report`}><FileDown size={14} /> Download Markdown report</a>
                <a className="report-link" href={`/api/evaluations/${result.evaluationId}/report?format=json`}><FileDown size={14} /> JSON evidence</a>
              </div>}
            </>
          )}
        </div>
      )}

      <div style={{ marginTop: '2rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', color: '#94a3b8', fontSize: '0.875rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Sliders size={14} /> AI Task Detection Strictness</span>
          <span>{strictness}% Confidence Required</span>
        </div>
        <input
          type="range" min="10" max="100" value={strictness}
          onChange={(e) => setStrictness(Number(e.target.value))}
        />
      </div>

      <div className="slide-in-right" style={{ display: 'flex', gap: '1.5rem', marginTop: '2rem', flexWrap: 'wrap' }}>
        <div style={{ background: 'rgba(56, 189, 248, 0.05)', padding: '1.25rem', borderRadius: '12px', flex: '1 1 200px', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
          <FileCode color="#38bdf8" style={{ marginBottom: '0.5rem' }} />
          <strong style={{ display: 'block', fontSize: '1.1rem' }}>Profile Check</strong>
          <span style={{ color: '#94a3b8', fontSize: '0.875rem' }}>{githubProfileUrl ? 'GitHub profile detected' : 'Awaiting profile URL'}</span>
        </div>
        <div style={{ background: 'rgba(192, 132, 252, 0.05)', padding: '1.25rem', borderRadius: '12px', flex: '1 1 200px', border: '1px solid rgba(192, 132, 252, 0.2)' }}>
          <CheckCircle color="#c084fc" style={{ marginBottom: '0.5rem' }} />
          <strong style={{ display: 'block', fontSize: '1.1rem' }}>Current Score</strong>
          <span style={{ color: '#94a3b8', fontSize: '0.875rem' }}>{scoreSummary}</span>
        </div>
        <div style={{ background: 'rgba(56, 189, 248, 0.05)', padding: '1.25rem', borderRadius: '12px', flex: '1 1 200px', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
          <Clock color="#38bdf8" style={{ marginBottom: '0.5rem' }} />
          <strong style={{ display: 'block', fontSize: '1.1rem' }}>Task Availability</strong>
          <span style={{ color: '#94a3b8', fontSize: '0.875rem' }}>{result?.taskAvailable === true ? 'Task found' : result?.taskAvailable === false ? 'Task missing' : 'Waiting'}</span>
        </div>
      </div>
    </div>
  );
}