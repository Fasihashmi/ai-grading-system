"use client";
import { useState } from 'react';
import { GitPullRequest, Info, X } from 'lucide-react';
import Link from 'next/link';

export default function Header() {
  const [showModal, setShowModal] = useState(false);

  return (
    <>
      <header className="glass-panel slide-up" style={{ 
        padding: '1rem 2rem', display: 'flex', alignItems: 'center', 
        justifyContent: 'space-between', margin: '1rem', 
        position: 'sticky', top: '1rem', zIndex: 100 
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <GitPullRequest color="#38bdf8" size={28} />
          <div>
            <h1 style={{ 
              margin: 0, fontSize: '1.25rem', fontWeight: '800', 
              background: 'linear-gradient(to right, #38bdf8, #c084fc)', 
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>
              AI Code Assessor
            </h1>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Data Science FYP 2026</span>
          </div>
        </div>
        <nav style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <Link href="/method" className="header-link">New grading</Link>
            <Link href="/history" className="header-link">Past results</Link>
           <button 
             onClick={() => setShowModal(true)}
             className="click-effect"
             style={{
               background: 'transparent', border: '1px solid rgba(255,255,255,0.1)',
               color: '#f8fafc', padding: '0.5rem 1rem', borderRadius: '8px',
               cursor: 'pointer', display: 'flex', alignItems: 'center',
               gap: '0.5rem', fontSize: '0.875rem'
             }}>
             <Info size={16} /> Project Details
           </button>
           <span style={{ 
             fontSize: '0.875rem', color: '#38bdf8',
             background: 'rgba(56, 189, 248, 0.1)', padding: '0.4rem 1rem',
             borderRadius: '20px', fontWeight: '600',
             border: '1px solid rgba(56, 189, 248, 0.2)'
           }}>
             Evaluation Engine: Ready
           </span>
        </nav>
      </header>

      {/* Project Info Modal */}
      {showModal && (
        <div className="fade-in" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.8)', backdropFilter: 'blur(4px)',
          zIndex: 999, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="glass-panel slide-up" style={{
            width: '90%', maxWidth: '500px', padding: '2rem', position: 'relative'
          }}>
            <button 
              onClick={() => setShowModal(false)}
              className="click-effect"
              style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
              <X size={24} />
            </button>
            <h2 style={{ marginTop: 0, color: '#38bdf8' }}>Final Year Project Overview</h2>
            <p style={{ color: '#f8fafc', lineHeight: '1.6' }}>
              This application deploys a strict heuristic AI evaluator designed to parse GitHub repositories, identify tech stacks, assess execution viability, and detect unauthorized LLM-generated code.
            </p>
            <ul style={{ color: '#94a3b8', lineHeight: '1.8', paddingLeft: '1.2rem' }}>
              <li><strong>Module:</strong> Computer Science</li>
              <li><strong>Specialization:</strong> Advance Web Development</li>
            </ul>
          </div>
        </div>
      )}
    </>
  );
}