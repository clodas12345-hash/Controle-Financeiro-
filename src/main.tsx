import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

window.addEventListener('error', (event) => {
  const msg = event.message || '';
  if (msg.includes('WebSocket') || msg.includes('@vite/client')) {
    event.preventDefault();
    return;
  }
  console.error("Global error caught:", event.error);
});

window.addEventListener('unhandledrejection', (event) => {
  const reasonStr = (event.reason && (event.reason.message || String(event.reason))) || '';
  if (reasonStr.includes('WebSocket') || reasonStr.includes('@vite/client')) {
    event.preventDefault();
    return;
  }
  console.error("Unhandled promise rejection:", event.reason);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
