/**
 * If a screen crashes while rendering, show a short message and a reload
 * button instead of a blank page, and report it (errorReporting.ts). Outside
 * the app's language state on purpose, since that state may be what broke,
 * so the message is in both English and Spanish.
 */

import { Component, type ReactNode } from 'react';
import { reportClientError } from '@/lib/errorReporting';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    reportClientError('render', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="wrap" style={{ paddingTop: 48 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Something went wrong on this page.</h2>
          <p>Reload to try again.</p>
          <p className="muted" lang="es">Algo salió mal en esta página. Vuelva a cargarla para intentarlo de nuevo.</p>
          <button className="btn primary" onClick={() => window.location.reload()}>Reload / Recargar</button>
        </div>
      </main>
    );
  }
}
