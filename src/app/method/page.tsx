import Link from 'next/link';
import { ArrowRight, Database, FolderSearch, GitBranch, History, ListChecks } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';

const methods = [
  { href: '/github', icon: GitBranch, title: 'One GitHub repository', description: 'Check one public student profile or repository with full repository evidence.' },
  { href: '/local', icon: FolderSearch, title: 'One local repository', description: 'Inspect a folder on this computer, including code, tests, configuration, and documentation.' },
  { href: '/bulk', icon: ListChecks, title: 'Bulk student list', description: 'Drop a text, CSV, or JSON list and process up to 1,000 repositories with individual records.' },
  { href: '/history', icon: History, title: 'Past results and knowledge', description: 'Search previous students, runs, grades, evidence, and downloadable reports.' }
];

export default function MethodPage() {
  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Header />
      <main className="method-page" style={{ flex: 1, padding: '2rem 1rem 4rem' }}>
        <div className="method-intro">
          <span className="eyebrow">Start here</span>
          <h2>How would you like to grade?</h2>
          <p>Choose a workflow. You can change methods later, and every completed evaluation is saved to your local history.</p>
        </div>
        <div className="method-grid">
          {methods.map(({ href, icon: Icon, title, description }) => (
            <Link href={href} className="method-card" key={title}>
              <Icon size={25} color="#67e8f9" />
              <span className="method-card-title">{title}</span>
              <span className="method-card-description">{description}</span>
              <span className="method-card-action">Choose method <ArrowRight size={16} /></span>
            </Link>
          ))}
        </div>
        <div className="method-note"><Database size={18} color="#86efac" /><span>History and AI knowledge stay on this computer in separate local SQLite databases.</span></div>
      </main>
      <Footer />
    </div>
  );
}
