import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { openPersonal } from './personal/account';
import './index.css';

void openPersonal().then((isLeaving) => {
  if (isLeaving) return;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
