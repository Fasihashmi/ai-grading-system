"use client";
import { useRef, useState } from 'react';
import { Download, FileText, Pause, Play, RotateCcw, Volume2, VolumeX, XCircle } from 'lucide-react';

const MAX_REPOSITORIES = 1000;
const WORKERS = 3;

function parseTargets(text) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map((item) => typeof item === 'string' ? { target: item } : { target: item.repository ?? item.path ?? item.url ?? '', studentKey: item.studentKey ?? item.studentId ?? item.student ?? item.name ?? '', displayName: item.displayName ?? item.student ?? item.name ?? '' }).filter((item) => item.target);
    } catch {
      // Fall back to line parsing for an incomplete JSON file.
    }
  }
  return trimmed.split(/\r?\n/).map((line) => {
    const cleanLine = line.trim().replace(/^['"]|['"]$/g, '');
    if (!cleanLine || cleanLine.startsWith('#')) return null;
    const fields = cleanLine.includes('|') ? cleanLine.split('|').map((field) => field.trim()) : cleanLine.split(',').map((field) => field.trim());
    if (fields.length > 1 && !/^https?:\/\//i.test(fields[0]) && fields[0].toLowerCase() !== 'student' && fields[0].toLowerCase() !== 'name') return { displayName: fields[0], studentKey: fields[0], target: fields.slice(1).join(',') };
    if (['repository', 'url', 'path'].includes(cleanLine.toLowerCase())) return null;
    return { target: cleanLine };
  }).filter(Boolean);
}

function makeId(target, index) {
  return `${index}-${target}`;
}

function getResult(data) {
  return data?.result ?? data;
}

function sleep(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

export default function BulkEvaluationPanel({ taskPrompt, strictness, n8nWebhookUrl, onEvaluationComplete, onBatchComplete }) {
  const [items, setItems] = useState([]);
  const [isRunning, setIsRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [message, setMessage] = useState('Drop a repository list here to prepare a batch.');
  const cancelRef = useRef(false);
  const runIdRef = useRef(null);
  const fileInputRef = useRef(null);

  const addTargets = (targets) => {
    const normalizedTargets = targets.map((item) => typeof item === 'string' ? { target: item } : item).filter((item) => item.target?.trim());
    const uniqueTargets = [...new Map(normalizedTargets.map((item) => [item.target.trim(), { ...item, target: item.target.trim() }])).values()].slice(0, MAX_REPOSITORIES);
    setItems(uniqueTargets.map((item, index) => ({ ...item, id: makeId(item.target, index), status: 'queued', attempts: 0 })));
    setMessage(`${uniqueTargets.length} unique repositories queued${targets.length > MAX_REPOSITORIES ? ` (limited to ${MAX_REPOSITORIES})` : ''}.`);
  };

  const handleFile = async (file) => {
    if (!file) return;
    if (file.size > 2_000_000) {
      setMessage('This list is larger than 2 MB. Split it into smaller batches for stability.');
      return;
    }
    addTargets(parseTargets(await file.text()));
  };

  const playSound = (success) => {
    if (!soundEnabled || typeof window === 'undefined') return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = success ? 740 : 220;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.045, context.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.2);
  };

  const evaluateTarget = async (item) => {
    const target = item.target;
    const isGitHub = /^https?:\/\/(www\.)?github\.com\//i.test(target);
    const body = isGitHub
      ? (() => {
        const parsed = new URL(target);
        const segments = parsed.pathname.split('/').filter(Boolean);
        return { githubProfileUrl: `https://github.com/${segments[0] ?? ''}`, repositoryUrl: segments.length > 1 ? target : '', userTask: taskPrompt, strictness, studentKey: item.studentKey, studentName: item.displayName };
      })()
      : { repositoryPath: target, userTask: taskPrompt, strictness, n8nWebhookUrl, studentKey: item.studentKey, studentName: item.displayName };
    const endpoint = isGitHub ? '/api?action=evaluate' : '/api?action=local-evaluate';
    if (runIdRef.current) body.runId = runIdRef.current;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || 'Evaluation failed.');
        return { result: getResult(data), attempts: attempt };
      } catch (error) {
        if (attempt === 3) throw error;
        await sleep(350 * attempt);
      }
    }
    throw new Error('Evaluation failed.');
  };

  const startBatch = async () => {
    if (!items.length || isRunning || !taskPrompt.trim()) return;
    cancelRef.current = false;
    const runResponse = await fetch('/api?action=runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'bulk', task: taskPrompt, total: items.length })
    });
    const runData = await runResponse.json();
    if (!runResponse.ok || !runData.success) {
      setMessage(runData.error || 'Could not create a knowledge run.');
      return;
    }
    runIdRef.current = runData.runId;
    setIsRunning(true);
    setMessage('Batch running with three concurrent workers.');
    let nextIndex = 0;
    let completedCount = 0;
    let failedCount = 0;
    const worker = async () => {
      while (!cancelRef.current) {
        const index = nextIndex;
        nextIndex += 1;
        if (index >= items.length) return;
        const item = items[index];
        if (item.status === 'success') continue;
        setItems((current) => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, status: 'running' } : entry));
        try {
          const response = await evaluateTarget(item);
          const result = response.result;
          completedCount += 1;
          setItems((current) => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, status: 'success', score: result.score ?? 0, grade: result.grade ?? 'N/A', attempts: response.attempts, summary: result.summary } : entry));
          playSound(true);
          onEvaluationComplete?.(result);
        } catch (error) {
          failedCount += 1;
          const errorMessage = error instanceof Error ? error.message : 'Evaluation failed.';
          setItems((current) => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, status: 'error', attempts: 3, error: errorMessage } : entry));
          playSound(false);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(WORKERS, items.length) }, worker));
    setIsRunning(false);
    await fetch(`/api?action=runs&id=${runIdRef.current}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: completedCount, failed: failedCount, status: cancelRef.current ? 'paused' : 'completed' })
    });
    onBatchComplete?.();
    setMessage(cancelRef.current ? 'Batch paused. Resume to continue queued repositories.' : 'Batch complete. Export the results or start another list.');
  };

  const completed = items.filter((item) => item.status === 'success').length;
  const failed = items.filter((item) => item.status === 'error').length;
  const running = items.filter((item) => item.status === 'running').length;
  const progress = items.length ? Math.round(((completed + failed) / items.length) * 100) : 0;
  const exportResults = () => {
    const rows = [['student', 'repository', 'status', 'score', 'grade', 'attempts', 'error'], ...items.map((item) => [item.displayName ?? item.studentKey ?? '', item.target, item.status, item.score ?? '', item.grade ?? '', item.attempts ?? 0, item.error ?? ''])];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'repository-evaluation-results.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section id="bulk-workflow" className="glass-panel slide-up bulk-panel" style={{ padding: '1.5rem', marginBottom: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}><FileText size={19} color="#fbbf24" style={{ verticalAlign: 'middle', marginRight: 8 }} /> Batch repository grading</h2>
          <p style={{ margin: '0.45rem 0 0', color: '#94a3b8', fontSize: '0.85rem', lineHeight: 1.5 }}>Drop a text, CSV, or JSON list containing local folders or GitHub repository URLs. The queue safely handles up to 1,000 entries.</p>
        </div>
        <button className="icon-button" onClick={() => setSoundEnabled((enabled) => !enabled)} title={soundEnabled ? 'Mute completion sounds' : 'Enable completion sounds'} aria-label={soundEnabled ? 'Mute completion sounds' : 'Enable completion sounds'}>{soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
      </div>

      <div
        className="drop-zone"
        onDragOver={(event) => { event.preventDefault(); event.currentTarget.classList.add('is-dragging'); }}
        onDragLeave={(event) => event.currentTarget.classList.remove('is-dragging')}
        onDrop={(event) => { event.preventDefault(); event.currentTarget.classList.remove('is-dragging'); void handleFile(event.dataTransfer.files[0]); }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') fileInputRef.current?.click(); }}
      >
        <input ref={fileInputRef} type="file" accept=".txt,.csv,.json,text/plain,text/csv,application/json" hidden onChange={(event) => void handleFile(event.target.files?.[0])} />
        <Download size={22} color="#67e8f9" />
        <strong>Drop repository list here</strong>
        <span>or click to choose a file</span>
      </div>

      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.9rem' }}>
        <button className="click-effect primary-button" onClick={startBatch} disabled={!items.length || isRunning || !taskPrompt.trim()} style={{ border: 0, borderRadius: 9, padding: '0.7rem 0.9rem', background: '#fbbf24', color: '#422006', cursor: !items.length || isRunning ? 'not-allowed' : 'pointer', fontWeight: 700, opacity: !items.length || isRunning ? 0.55 : 1 }}>{isRunning ? <><Pause size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />Running</> : <><Play size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />Start batch</>}</button>
        {isRunning && <button className="click-effect" onClick={() => { cancelRef.current = true; }} style={{ border: '1px solid rgba(253,164,175,0.35)', borderRadius: 9, padding: '0.7rem 0.9rem', background: 'rgba(253,164,175,0.1)', color: '#fda4af', cursor: 'pointer' }}><Pause size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />Pause queue</button>}
        {items.length > 0 && <button className="icon-button" onClick={() => { cancelRef.current = true; setItems([]); setMessage('Queue cleared.'); }} title="Clear queue" aria-label="Clear queue"><RotateCcw size={16} /></button>}
        {completed + failed > 0 && <button className="icon-button" onClick={exportResults} title="Export CSV results" aria-label="Export CSV results"><Download size={16} /></button>}
        <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>{message}</span>
      </div>

      {items.length > 0 && <>
        <div className="progress-track" aria-label={`${progress}% complete`}><span style={{ width: `${progress}%` }} /></div>
        <div style={{ display: 'flex', gap: '1rem', color: '#94a3b8', fontSize: '0.78rem', margin: '0.55rem 0' }}><span>{progress}% complete</span><span>{completed} passed</span><span>{failed} errors</span><span>{running} active</span></div>
        <div className="bulk-results" aria-live="polite">
          {items.slice(0, 1000).map((item) => (
            <div key={item.id} className={`bulk-row status-${item.status}`}>
              <span className="status-dot" />
              <span className="bulk-target" title={item.target}>{item.displayName ? `${item.displayName} · ${item.target}` : item.target}</span>
              <span>{item.status === 'success' ? `${item.score}/100 · ${item.grade}` : item.status === 'error' ? <span title={item.error}><XCircle size={15} /></span> : item.status === 'running' ? 'Scanning' : 'Queued'}</span>
            </div>
          ))}
        </div>
      </>}
    </section>
  );
}
