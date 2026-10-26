"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, MessageCircle, Search, Users } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';

type Student = { id: number; studentKey: string; displayName: string; repository: string; updatedAt: string; evaluationCount: number; bestScore: number | null; latestEvaluationId: number | null };
type Run = { id: number; method: string; task: string; total: number; completed: number; failed: number; status: string };
type Match = { studentKey: string; displayName: string; repository: string; score: number; grade: string; evaluationId: number | null; createdAt: string };

export default function HistoryPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('Ask about a student, score, repository, or previous grading run.');
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const response = await fetch('/api/knowledge');
      const data = await response.json();
      if (cancelled) return;
      if (data.success) {
        setStudents(data.students);
        setRuns(data.runs);
      }
      setLoading(false);
    };
    void load();
    return () => { cancelled = true; };
  }, []);

  const ask = async () => {
    if (!question.trim()) return;
    const response = await fetch('/api/knowledge/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) });
    const data = await response.json();
    setAnswer(data.answer ?? data.error ?? 'No answer available.');
    setMatches(data.matches ?? []);
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Header />
      <main style={{ flex: 1, padding: '1.5rem 1rem 4rem' }}>
        <div className="history-heading">
          <div><Link href="/method" className="back-link"><ArrowLeft size={15} /> Choose another method</Link><h2>Past results and AI knowledge</h2><p>Search the locally saved evaluation history. Answers are grounded in stored results and show the matching records.</p></div>
          <span className="history-count"><Users size={16} /> {students.length} students saved</span>
        </div>

        <section className="history-ask glass-panel">
          <div className="history-search-row"><Search size={19} color="#67e8f9" /><input value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void ask(); }} placeholder="Which student had the highest score? What grade did C:\\student-project receive?" aria-label="Ask about past evaluations" /><button onClick={ask}><MessageCircle size={16} /> Ask history</button></div>
          <div className="history-answer">{answer}</div>
          {matches.length > 0 && <div className="history-matches">{matches.map((match) => <div className="history-match" key={`${match.studentKey}-${match.createdAt}`}><span><strong>{match.displayName}</strong><small>{match.repository}</small></span><b>{match.score}/100 · {match.grade}</b>{match.evaluationId && <a href={`/api/evaluations/${match.evaluationId}/report`} title="Download report"><Download size={15} /></a>}</div>)}</div>}
        </section>

        <section className="history-section"><h3>Students</h3>{loading ? <p className="muted">Loading saved knowledge...</p> : students.length === 0 ? <p className="muted">No saved student evaluations yet.</p> : <div className="student-grid">{students.map((student) => <article className="student-card" key={student.studentKey}><div><strong>{student.displayName}</strong><small title={student.repository}>{student.repository}</small></div><span>{student.evaluationCount} run{student.evaluationCount === 1 ? '' : 's'}</span><b>{student.bestScore ?? 0}/100 best</b>{student.latestEvaluationId && <a href={`/api/evaluations/${student.latestEvaluationId}/report?format=txt`} title="Download latest text report"><Download size={15} /></a>}</article>)}</div>}</section>
        <section className="history-section"><h3>Grading runs</h3><div className="run-list">{runs.length === 0 ? <p className="muted">No runs saved yet.</p> : runs.map((run) => <div className="run-row" key={run.id}><span><strong>Run #{run.id}</strong><small>{run.method} · {run.task}</small></span><span>{run.completed}/{run.total} completed · {run.failed} errors</span><b className={`run-${run.status}`}>{run.status}</b></div>)}</div></section>
      </main>
      <Footer />
    </div>
  );
}
