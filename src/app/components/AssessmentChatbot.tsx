"use client";

import { FormEvent, useState } from 'react';
import { Bot, MessageCircle, Send, X } from 'lucide-react';

type Message = { role: 'assistant' | 'user'; text: string };

export default function AssessmentChatbot() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: 'Hi! Ask me about saved grades, rubric checkpoints, or a previous repository evaluation.' }
  ]);

  const ask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = question.trim();
    if (!text || busy) return;
    setMessages((current) => [...current, { role: 'user', text }]);
    setQuestion('');
    setBusy(true);
    try {
      const response = await fetch('/api?action=ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'The history assistant could not answer.');
      setMessages((current) => [...current, { role: 'assistant', text: data.answer }]);
    } catch (error) {
      setMessages((current) => [...current, {
        role: 'assistant',
        text: error instanceof Error ? error.message : 'The history assistant could not answer.'
      }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="assessment-chat">
      {open && <section className="assessment-chat-panel" aria-label="Assessment history chatbot">
        <div className="assessment-chat-heading">
          <span><Bot size={18} /> Assessment helper</span>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close chatbot"><X size={18} /></button>
        </div>
        <div className="assessment-chat-messages" aria-live="polite">
          {messages.map((message, index) => <p className={`chat-message chat-${message.role}`} key={`${index}-${message.role}`}>{message.text}</p>)}
          {busy && <p className="chat-message chat-assistant">Looking through saved evaluations…</p>}
        </div>
        <form className="assessment-chat-form" onSubmit={ask}>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about saved results…" aria-label="Ask the assessment helper" />
          <button type="submit" disabled={busy || !question.trim()} aria-label="Send question"><Send size={16} /></button>
        </form>
        <small>Answers use saved grading history; no external AI service is contacted.</small>
      </section>}
      <button className="assessment-chat-toggle" type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <MessageCircle size={19} /> {open ? 'Close chat' : 'Ask assessor'}
      </button>
    </div>
  );
}
