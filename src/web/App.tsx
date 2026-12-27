import { lazy, Suspense, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { REPO } from './data.ts';
import { Landing } from './Landing.tsx';

const Cards = lazy(() => import('./Cards.tsx'));
const Check = lazy(() => import('./Check.tsx'));
const Groups = lazy(() => import('./Groups.tsx'));
const Launch = lazy(() => import('./Launch.tsx'));
const Data = lazy(() => import('./Data.tsx'));
const Paper = lazy(() => import('./Paper.tsx'));

export function navigate(to: string) {
  history.pushState(null, '', to);
  dispatchEvent(new PopStateEvent('popstate'));
  const id = to.split('#')[1];
  if (id && id.length < 40) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  else scrollTo(0, 0);
}

/** In-site link: changes the page without a reload. */
export function Go({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const click = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };
  return (
    <a href={to} className={className} onClick={click}>
      {children}
    </a>
  );
}

const NAV = [['/cards', 'Cards'], ['/check', 'Check a card'], ['/groups', 'For groups'], ['/launch', 'For launches'], ['/data', 'Data'], ['/paper', 'Whitepaper']] as const;
const TITLES: Record<string, string> = { '/cards': 'Your cards', '/check': 'Check a card', '/groups': 'For groups', '/launch': 'For launches', '/data': 'The data', '/paper': 'Whitepaper' };

export function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const on = () => setPath(location.pathname);
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  useEffect(() => {
    document.title = TITLES[path] ? `${TITLES[path]} | Receipts` : 'Receipts: show the card, not the wallet';
  }, [path]);

  const page = path === '/cards' ? <Cards /> : path === '/check' || path.startsWith('/c/') ? <Check /> : path === '/groups' ? <Groups /> : path === '/launch' ? <Launch /> : path === '/data' ? <Data /> : path === '/paper' ? <Paper /> : <Landing />;
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="mint">
        <nav className="wrap nav" aria-label="Main">
          <Go to="/" className="wordmark">
            Receipts
          </Go>
          {NAV.map(([to, name], i) => (
            <Go key={to} to={to} className={i > 1 ? 'wide' : undefined}>
              {name}
            </Go>
          ))}
        </nav>
      </header>
      <main id="main">
        <Suspense fallback={<p className="wrap loading">Loading the page.</p>}>{page}</Suspense>
      </main>
      <footer className="ink foot">
        <div className="wrap foot-row">
          <p className="small">Receipts is an entry for the BNB Chain Privacy Hackathon. It is not part of Four.meme.</p>
          {NAV.slice(2).map(([to, name]) => (
            <Go key={to} to={to}>
              {name}
            </Go>
          ))}
          <a href={REPO}>Source</a>
        </div>
      </footer>
    </>
  );
}
