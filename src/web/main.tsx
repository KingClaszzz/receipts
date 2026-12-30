import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/sofia-sans/index.css';
import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

// A new version removes the files of the old one, so a tab that was open has to start again. Not twice in a minute.
addEventListener('vite:preloadError', () => {
  if (Date.now() - Number(sessionStorage.getItem('restarted')) < 60_000) return;
  sessionStorage.setItem('restarted', String(Date.now()));
  location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
