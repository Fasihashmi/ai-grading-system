export default function Footer() {
  return (
    <footer className="slide-up delay-3" style={{ 
      padding: '3rem 2rem 2rem 2rem', color: '#64748b', 
      marginTop: '4rem', borderTop: '1px solid rgba(255,255,255,0.05)',
      background: 'linear-gradient(to top, rgba(15, 23, 42, 1), transparent)'
    }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '2rem' }}>
        <div>
          <h3 style={{ color: '#f8fafc', margin: '0 0 1rem 0', fontSize: '1rem' }}>AI Code Evaluator Engine</h3>
          <p style={{ margin: 0, fontSize: '0.875rem', maxWidth: '300px', lineHeight: '1.6' }}>
            A final year capstone project focusing on automated AI code evaluation, execution viability checks, and heuristic grading.
          </p>
        </div>
        
        <div>
          <h3 style={{ color: '#f8fafc', margin: '0 0 1rem 0', fontSize: '1rem' }}>Architecture Details</h3>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '0.875rem', lineHeight: '1.8' }}>
            <li>Frontend UI: Next.js (React)</li>
            <li>Logic Ruleset: System Prompt Parsing</li>
            <li>Status: Prototype Interface</li>
          </ul>
        </div>
      </div>
      
      <div style={{ textAlign: 'center', marginTop: '3rem', fontSize: '0.875rem', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '1.5rem' }}>
        <p>© {new Date().getFullYear()} University Final Year Project Submission. All rights reserved.</p>
      </div>
    </footer>
  );
}