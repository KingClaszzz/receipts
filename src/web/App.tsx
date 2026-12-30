import { lazy, Suspense, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { REPO } from './data.ts';
import { Landing } from './Landing.tsx';

const Cards = lazy(() => import('./Cards.tsx'));
const Check = lazy(() => import('./Check.tsx'));
const Post = lazy(() => import('./Post.tsx'));
const Groups = lazy(() => import('./Groups.tsx'));
const Launch = lazy(() => import('./Launch.tsx'));
const Testnet = lazy(() => import('./Testnet.tsx'));
const Data = lazy(() => import('./Data.tsx'));
const Paper = lazy(() => import('./Paper.tsx'));

/** Goes to the part of the page that the address names, once it is there. Pages and their numbers load late. */
function jump(tries = 50) {
  const id = location.hash.slice(1);
  if (!id || id.length >= 40) return;
  const part = document.getElementById(id);
  if (part) part.scrollIntoView();
  else if (tries) setTimeout(jump, 100, tries - 1);
}
export function navigate(to: string) {
  history.pushState(null, '', to);
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
  requestAnimationFrame(() => jump());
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

/** Goes after "Making the proof": the workers that make it cannot report that they ran out of memory. */
export function Slow() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(setLate, 45_000, true);
    return () => clearTimeout(timer);
  }, []);
  return late ? ' Still working. A slow device can need two minutes. If nothing has come by then, reload the page and try again.' : null;
}

const NAV = [['/cards', 'Cards'], ['/check', 'Check a card'], ['/post', 'Before you post'], ['/groups', 'For groups'], ['/launch', 'For launches'], ['/testnet', 'Testnet'], ['/paper', 'Whitepaper'], ['/data', 'Data']] as const;
const TITLES: Record<string, string> = { '/cards': 'Your cards', '/check': 'Check a card', '/post': 'Before you post', '/groups': 'For groups', '/launch': 'For launches', '/testnet': 'On testnet', '/data': 'The data', '/paper': 'Whitepaper' };

export function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const on = () => setPath(location.pathname);
    addEventListener('popstate', on);
    jump();
    return () => removeEventListener('popstate', on);
  }, []);
  useEffect(() => {
    document.title = TITLES[path] ? `${TITLES[path]} | Receipts` : 'Receipts: show the card, not the wallet';
  }, [path]);

  const page = path === '/cards' ? <Cards /> : path === '/check' || path.startsWith('/c/') ? <Check /> : path === '/post' ? <Post /> : path === '/groups' ? <Groups /> : path === '/launch' ? <Launch /> : path === '/testnet' ? <Testnet /> : path === '/data' ? <Data /> : path === '/paper' ? <Paper /> : <Landing />;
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
          {NAV.slice(0, -1).map(([to, name], i) => (
            <Go key={to} to={to} className={i ? 'wide' : undefined}>
              {name}
            </Go>
          ))}
          <details className="menu" key={path}>
            <summary>Menu</summary>
            <div className="menu-list">
              {NAV.slice(1).map(([to, name]) => (
                <Go key={to} to={to}>
                  {name}
                </Go>
              ))}
            </div>
          </details>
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
