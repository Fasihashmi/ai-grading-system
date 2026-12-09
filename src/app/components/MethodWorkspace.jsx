"use client";
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Database, FileDown, FolderSearch, GitBranch, ListChecks, Search, ShieldCheck } from 'lucide-react';
import Header from './Header';
import Footer from './Footer';
import BulkEvaluationPanel from './BulkEvaluationPanel';

const methodConfig = {
  github: { title: 'GitHub repository grading', description: 'Inspect a public profile or repository, then grade its structure, source, task evidence, and product readiness.', icon: GitBranch },
  local: { title: 'Local repository grading', description: 'Read a repository folder on this computer and keep the evidence and reports in the shared local databases.', icon: FolderSearch },
  bulk: { title: 'Bulk student grading', description: 'Process a named list of up to 1,000 repositories with an individual knowledge record for every student.', icon: ListChecks }
};

function ResultEvidence({ result }) {
  const scan = result?.scan;
  const assessment = scan?.assessment;
  const analysis = result?.analysis;
  if (!result) return null;
  return <section className="result-evidence glass-panel">
    <div className="result-evidence-heading"><div><span className="eyebrow">Evidence-backed result</span><h2>{result.grade ?? 'N/A'} · {result.score ?? 0}/100</h2></div><span className="risk-label">{result.riskLevel ?? 'Unknown'} risk</span></div>
    <p>{result.summary ?? 'No summary returned.'}</p>
    <div className="evidence-facts"><span><b>{result.repositoryCount ?? 1}</b> repositories available</span><span><b>{result.repositoryValidity?.valid ? 'Valid' : 'Needs review'}</b> repository status</span><span><b>{result.readiness?.score ?? 0}%</b> product readiness</span></div>
    <div className="evidence-sections"><div><h3>Languages</h3><p>{result.languages?.join(', ') || scan?.languages?.join(', ') || 'Not detected'}</p></div><div><h3>Technology and roles</h3><p>{result.technology?.join(', ') || scan?.technology?.join(', ') || 'Not detected'}</p></div><div><h3>Readiness</h3><p>{result.readiness?.level ?? 'Unknown'} · {result.readiness?.summary ?? 'No readiness summary.'}</p></div><div><h3>Repository validity</h3><p>{result.repositoryValidity?.reason ?? 'No validity details returned.'}</p></div></div>
    {analysis && <div className="explanation-panel"><div className="explanation-title"><span>Evidence analyst</span><b>{analysis.confidence}</b></div><p>{analysis.headline}</p><div className="explanation-grid"><div><h3>What happened</h3><ul>{analysis.howItHappened?.map((item) => <li key={item}>{item}</li>)}</ul></div><div><h3>What went wrong</h3><ul>{analysis.whatWentWrong?.map((item) => <li key={item}>{item}</li>)}</ul></div><div><h3>Why this score</h3><ul>{analysis.whyThisScore?.map((item) => <li key={item}>{item}</li>)}</ul></div><div><h3>Next steps</h3><ul>{analysis.nextSteps?.map((item) => <li key={item}>{item}</li>)}</ul></div></div></div>}
    {scan && <>
      <div className="assessment-grid">{[['Structure', assessment?.structure], ['Code strength', assessment?.codeQuality], ['Task implementation', assessment?.implementation], ['Product readiness', assessment?.product]].map(([label, value]) => <div className="assessment-score" key={label}><span>{label}</span><strong>{value ?? 0}/25</strong></div>)}</div>
      <div className="evidence-facts"><span><b>{scan.analyzedFileCount}</b> files analyzed</span><span><b>{scan.skippedFiles?.length ?? 0}</b> items skipped/excluded</span><span><b>{scan.scanComplete ? 'Yes' : 'No'}</b> complete scan</span></div>
      <div className="evidence-sections"><div><h3>Used to build the task</h3><p>{scan.technology?.join(', ') || scan.languages?.join(', ') || 'No technologies detected.'}</p></div><div><h3>AI-use estimate</h3><p>{scan.aiUseEstimate?.percent ?? 0}% likelihood · {scan.aiUseEstimate?.confidence ?? 'low'} confidence. This is a signal estimate, not proof of authorship.</p></div><div><h3>Workload readiness</h3><p>{scan.workload?.level ?? 'Unknown'} · {scan.workload?.score ?? 0}/100. {scan.workload?.summary ?? 'No workload summary.'}</p></div><div><h3>What could improve</h3><ul>{(scan.assessment?.improvements ?? ['No automated improvement suggestions.']).map((item) => <li key={item}>{item}</li>)}</ul></div></div>
      {scan.taskEvidence?.length > 0 && <div className="evidence-sections"><div><h3>Task criteria</h3><ul>{scan.taskEvidence.map((criterion) => <li key={criterion.criterion}><strong>{criterion.satisfied ? 'Confirmed' : 'Not confirmed'}:</strong> {criterion.criterion} ({Math.round(criterion.coverage * 100)}%)<small> Evidence: {criterion.evidenceFiles?.join(', ') || 'none'}</small></li>)}</ul></div></div>}
      {scan.architecture?.criteria?.length > 0 && <div className="evidence-sections"><div><h3>Architecture checklist · {scan.architecture.satisfiedCount}/{scan.architecture.totalCount} ({scan.architecture.score}%)</h3><ul>{scan.architecture.criteria.map((criterion) => <li key={criterion.id}><strong>{criterion.satisfied ? 'Confirmed' : 'Not confirmed'}:</strong> {criterion.id}. {criterion.criterion}<small>{criterion.details} Evidence: {criterion.evidenceFiles?.join(', ') || 'none'}{criterion.missingEvidence?.length ? ` Missing: ${criterion.missingEvidence.join(' ')}` : ''}</small></li>)}</ul></div></div>}
      {scan.fileAnalysis?.length > 0 && <div className="evidence-sections"><div><h3>File responsibilities</h3><ul>{scan.fileAnalysis.slice(0, 100).map((file) => <li key={file.path}><strong>{file.path}</strong> · {file.roles?.join(', ')} · {file.summary}</li>)}</ul></div></div>}
      {result.evaluationId && <div className="report-actions"><a className="report-link" href={`/api?action=report&id=${result.evaluationId}&format=txt`}><FileDown size={14} /> Text report</a><a className="report-link" href={`/api?action=report&id=${result.evaluationId}`}><FileDown size={14} /> Markdown report</a><a className="report-link" href={`/api?action=report&id=${result.evaluationId}&format=json`}><FileDown size={14} /> JSON evidence</a></div>}
    </>}
  </section>;
}

export default function MethodWorkspace({ method }) {
  const config = methodConfig[method];
  const Icon = config.icon;
  const [task, setTask] = useState('Check whether the final-year project task is implemented and grade the complete repository.');
  const [strictness, setStrictness] = useState(85);
  const [profileUrl, setProfileUrl] = useState('');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [repositoryPath, setRepositoryPath] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const evaluate = async () => {
    setBusy(true); setMessage('');
    try {
      const endpoint = method === 'github' ? '/api?action=evaluate' : '/api?action=local-evaluate';
      const body = method === 'github' ? { githubProfileUrl: profileUrl, repositoryUrl, userTask: task, strictness } : { repositoryPath, userTask: task, strictness };
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Evaluation failed.');
      setResult(data.result ? { ...data.result, evaluationId: data.evaluationId } : data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Evaluation failed.');
    } finally { setBusy(false); }
  };

  return <div className="method-workspace"><Header /><main>
    <div className="workspace-topline"><Link href="/method" className="back-link"><ArrowLeft size={15} /> Change grading method</Link><Link href="/history" className="back-link"><Database size={15} /> Past knowledge</Link></div>
    <section className="workspace-hero"><div className="workspace-icon"><Icon size={26} /></div><div><span className="eyebrow">Dedicated workflow</span><h1>{config.title}</h1><p>{config.description}</p></div></section>
    <section className="task-settings glass-panel"><label>Task or grading rubric<textarea value={task} onChange={(event) => setTask(event.target.value)} /></label><div className="strictness-row"><span><ShieldCheck size={16} /> Detection strictness</span><b>{strictness}%</b><input type="range" min="10" max="100" value={strictness} onChange={(event) => setStrictness(Number(event.target.value))} /></div></section>
    {method === 'github' && <section className="method-inputs glass-panel"><label><Search size={16} /> Student GitHub profile<input value={profileUrl} onChange={(event) => setProfileUrl(event.target.value)} placeholder="https://github.com/student-name" /></label><label>Repository URL <input value={repositoryUrl} onChange={(event) => setRepositoryUrl(event.target.value)} placeholder="https://github.com/student-name/project" /></label><button className="workspace-primary" disabled={busy || !profileUrl.trim() || !task.trim()} onClick={evaluate}>{busy ? 'Inspecting every available file...' : 'Inspect and grade repository'}</button></section>}
    {method === 'local' && <section className="method-inputs glass-panel"><label><FolderSearch size={16} /> Repository folder on this computer<input value={repositoryPath} onChange={(event) => setRepositoryPath(event.target.value)} placeholder="C:\\Students\\project-one" /></label><p className="input-hint">Source, configuration, tests, and documentation are read. Excluded or unreadable items are listed in the report.</p><button className="workspace-primary" disabled={busy || !repositoryPath.trim() || !task.trim()} onClick={evaluate}>{busy ? 'Opening and analyzing files...' : 'Inspect and grade folder'}</button></section>}
    {method === 'bulk' && <BulkEvaluationPanel taskPrompt={task} strictness={strictness} n8nWebhookUrl="" onEvaluationComplete={(value) => setResult(value)} onBatchComplete={() => setMessage('Batch saved to the shared knowledge database.')} />}
    {message && <div className="workspace-message">{message}</div>}
    <ResultEvidence result={result} />
  </main><Footer /></div>;
}
