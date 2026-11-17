import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AuthProvider } from './lib/auth';
import { PlanProvider } from './lib/plan';
import { EffectsProvider } from './lib/effects';
import { CurrencyProvider } from './lib/currency';
import { WatchlistProvider } from './lib/watchlist';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <EffectsProvider>
    <AuthProvider>
      <PlanProvider>
        <WatchlistProvider>
          <CurrencyProvider>
            <App />
          </CurrencyProvider>
        </WatchlistProvider>
      </PlanProvider>
    </AuthProvider>
    </EffectsProvider>
  </React.StrictMode>,
);
