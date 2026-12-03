import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PausedPage } from './PausedPage';

// The search tool and beta are paused (Connor, 2026-11-08). Reverting the
// commit that added this restores the full app, its public files and its
// page metadata.

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <StrictMode>
    <PausedPage />
  </StrictMode>,
);
