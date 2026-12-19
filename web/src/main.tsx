import React from 'react';
import ReactDOM from 'react-dom/client';
import { lazy, Suspense } from 'react';
import App from './App';

/** ?gallery shows the UI primitives in a separate chunk (for review and screenshots); never loaded otherwise. */
const Gallery = lazy(() => import('./ui/Gallery'));
const showGallery = new URLSearchParams(window.location.search).has('gallery');
import { AuthProvider } from './lib/auth';
import { PlanProvider } from './lib/plan';
import { ThemeProvider } from './lib/theme';
import { ToastProvider } from './ui/Toast';
import { CurrencyProvider } from './lib/currency';
import { WatchlistProvider } from './lib/watchlist';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
    <ToastProvider>
    <AuthProvider>
      <PlanProvider>
        <WatchlistProvider>
          <CurrencyProvider>
            {showGallery ? (
              <Suspense fallback={null}>
                <Gallery />
              </Suspense>
            ) : (
              <App />
            )}
          </CurrencyProvider>
        </WatchlistProvider>
      </PlanProvider>
    </AuthProvider>
    </ToastProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
