"use client";
import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Code, FileDown, Terminal, X } from 'lucide-react';

const SYSTEM_PROMPT = `# System Prompt: Expert AI Code Evaluator & Assessor

You are a strict AI code evaluator for student GitHub profiles. The workflow must be:
1. Ask which task the teacher wants to assess.
2. Collect the student GitHub profile URL.
3. Resolve the actual GitHub profile address.
4. Check whether the required task is available in the student's repositories.
5. Only grade the task if it exists; otherwise report it as missing.

You must return a structured score out of 100, repo status, risk level, and recommendations.`;

function formatEvaluationResult(result, githubProfileUrl, userTask) {
  if (!result) {
    return 'Evaluation completed. No structured payload was returned.';
  }

  if (typeof result === 'string') {
    return result;
  }

  const summary = result.summary || 'No summary returned.';
  const stack = Array.isArray(result.stack) && result.stack.length ? result.stack.join(', ') : 'Stack unavailable';
  const checks = Array.isArray(result.checks) && result.checks.length ? result.checks.map((item) => `• ${item}`).join('\n') : 'No checklist available.';

  return [
    `Profile: ${githubProfileUrl}`,
    `Task: ${userTask}`,
    `Task available: ${result.taskAvailable === true ? 'Yes' : 'No'}`,
    result.repository ? `Repository checked: ${result.repository}` : '',
    result.errorCode ? `Status: ${result.errorCode}` : '',
    `Score: ${result.score ?? 'N/A'} / 100 (${result.grade ?? 'N/A'})`,
    `Stack: ${stack}`,
    `Risk: ${result.riskLevel ?? 'Unspecified'}`,
    '',
    summary,
    '',
    'Checks:',
    checks,
    '',
    `Recommendation: ${result.recommendation ?? 'Review the implementation manually.'}`
  ].join('\n');
}

export default function ChatInterface({ githubProfileUrl, repositoryUrl, taskPrompt, strictness, latestResult, setLatestResult }) {
  const [messages, setMessages] = useState([
    { role: 'bot', text: 'Step 1: Tell me which task you want to check in the student GitHub profile. Step 2: Share the student GitHub profile URL so I can validate the actual account and repo.' }
  ]);
  const [input, setInput] = useState('');
  const [showConfig, setShowConfig] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const chatEndRef = useRef(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    const trimmedInput = input.trim();
    if (!trimmedInput || isSubmitting) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmedInput }]);
    setInput('');
    setIsSubmitting(true);

    try {
      if (!taskPrompt || !taskPrompt.trim()) {
        const taskText = trimmedInput;
        setMessages((prev) => [...prev, { role: 'bot', text: `Task captured: "${taskText}". Please now provide the student GitHub profile URL.` }]);
        setInput('');
        return;
      }

      if (!githubProfileUrl || !githubProfileUrl.trim()) {
        throw new Error('Please add the student GitHub profile URL in the form above first.');
      }

      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          githubProfileUrl,
          repositoryUrl,
          userTask: taskPrompt || trimmedInput,
          strictness
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setLatestResult({
          success: false,
          errorCode: data.errorCode || 'VALIDATION_FAILED',
          summary: data.error || 'Evaluation failed.',
          taskAvailable: false,
          score: 0,
          grade: 'N/A',
          repository: data.repository || repositoryUrl || githubProfileUrl,
          checks: ['The evaluation stopped before grading because the submitted repository or profile could not be validated.'],
          recommendation: data.error || 'Check the profile and repository URLs, then try again.'
        });
        throw new Error(data.error || 'Evaluation failed.');
      }

      const result = data.result ?? data;
      setLatestResult(result);
      const formattedText = formatEvaluationResult(result, githubProfileUrl, taskPrompt || trimmedInput);
      setMessages((prev) => [...prev, { role: 'bot', text: formattedText }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Evaluation failed.';
      setMessages((prev) => [...prev, { role: 'bot', text: message }]);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="glass-panel slide-up delay-2" style={{ display: 'flex', flexDirection: 'column', height: '600px', padding: '0' }}>
        <div style={{ padding: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Bot size={20} color="#38bdf8" />
            Evaluation Console
          </h2>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button
              onClick={() => setShowConfig(true)}
              className="click-effect"
              style={{ background: 'rgba(192,132,252,0.1)', border: '1px solid rgba(192,132,252,0.3)', color: '#c084fc', padding: '0.4rem 0.75rem', borderRadius: '8px', display: 'flex', gap: '0.5rem', alignItems: 'center', cursor: 'pointer', fontSize: '0.75rem' }}>
              <Terminal size={14} /> View System Prompt
            </button>
            <button
              onClick={() => {
                if (!latestResult) return;
                const blob = new Blob([formatEvaluationResult(latestResult, githubProfileUrl, taskPrompt || 'Assessment export')], { type: 'text/plain' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'student-task-assessment.txt';
                link.click();
                URL.revokeObjectURL(url);
              }}
              className="click-effect"
              style={{ background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.3)', color: '#38bdf8', padding: '0.4rem 0.75rem', borderRadius: '8px', display: 'flex', gap: '0.5rem', alignItems: 'center', cursor: latestResult ? 'pointer' : 'not-allowed', fontSize: '0.75rem', opacity: latestResult ? 1 : 0.6 }}>
              <FileDown size={14} /> Export Report
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.5rem', padding: '1.5rem' }}>
          {messages.map((msg, idx) => (
            <div key={idx} className="slide-in-right" style={{
              display: 'flex', gap: '1rem',
              alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '85%'
            }}>
              {msg.role === 'bot' && (
                <div style={{ background: 'rgba(30, 41, 59, 0.8)', padding: '0.75rem', borderRadius: '12px', height: 'fit-content', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <Bot size={20} color="#38bdf8" />
                </div>
              )}

              <div style={{
                background: msg.role === 'user' ? 'linear-gradient(135deg, #2563eb, #4f46e5)' : 'rgba(30, 41, 59, 0.6)',
                padding: '1rem 1.25rem', borderRadius: '16px',
                borderTopRightRadius: msg.role === 'user' ? '4px' : '16px',
                borderTopLeftRadius: msg.role === 'bot' ? '4px' : '16px',
                color: 'white', border: msg.role === 'bot' ? '1px solid rgba(255,255,255,0.05)' : 'none',
                lineHeight: '1.6', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', whiteSpace: 'pre-wrap'
              }}>
                {msg.text}
              </div>

              {msg.role === 'user' && (
                <div style={{ background: '#1e293b', padding: '0.75rem', borderRadius: '12px', height: 'fit-content', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <User size={20} color="#c084fc" />
                </div>
              )}
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        <div style={{ padding: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <div style={{ flex: 1, position: 'relative' }}>
              <Code size={20} color="#64748b" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Type the task you want checked, then the GitHub profile URL will be read from the form above..."
                disabled={isSubmitting}
                style={{
                  width: '100%', padding: '1rem 1rem 1rem 3rem', borderRadius: '12px',
                  border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(15, 23, 42, 0.8)',
                  color: 'white', outline: 'none', boxSizing: 'border-box', transition: 'border 0.3s', opacity: isSubmitting ? 0.7 : 1
                }}
                onFocus={(e) => e.target.style.border = '1px solid #c084fc'}
                onBlur={(e) => e.target.style.border = '1px solid rgba(255,255,255,0.1)'}
              />
            </div>
            <button
              className="btn-glow click-effect primary-button"
              onClick={handleSend}
              disabled={isSubmitting}
              style={{
                padding: '0 1.5rem', borderRadius: '12px', border: 'none',
                background: '#38bdf8', color: '#0f172a', cursor: isSubmitting ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: isSubmitting ? 0.7 : 1
              }}>
              {isSubmitting ? <span className="loading-dots"><span /><span /><span /></span> : <Send size={20} />}
            </button>
          </div>
        </div>
      </div>

      {showConfig && (
        <div className="fade-in" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.85)', backdropFilter: 'blur(8px)',
          zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div className="glass-panel slide-up" style={{
            width: '100%', maxWidth: '800px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', position: 'relative'
          }}>
            <div style={{ padding: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, color: '#c084fc', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Terminal size={20} /> Base Agent Instructions
              </h3>
              <button
                onClick={() => setShowConfig(false)}
                className="click-effect"
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <X size={24} />
              </button>
            </div>
            <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1 }}>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'monospace', fontSize: '0.875rem', color: '#38bdf8', lineHeight: '1.6' }}>
                {SYSTEM_PROMPT}
              </pre>
            </div>
          </div>
        </div>
      )}
    </>
  );
}