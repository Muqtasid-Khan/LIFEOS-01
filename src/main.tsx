import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ensureInitialLocaleReady } from './lib/i18n.ts';
import './index.css';
import App from './App.tsx';

void ensureInitialLocaleReady().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
