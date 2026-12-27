// Ensure window.fetch remains writable/settable in all environments
if (typeof window !== 'undefined' && window.fetch) {
  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (desc && !desc.writable && typeof desc.set !== 'function') {
      let currentFetch = window.fetch.bind(window);
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        enumerable: true,
        get: () => currentFetch,
        set: (v) => {
          currentFetch = v;
        },
      });
    }
  } catch (e) {
    console.warn('Failed to patch fetch', e);
  }
}

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import FirebaseErrorBoundary from './components/FirebaseErrorBoundary';
import './app/globals.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <FirebaseErrorBoundary>
      <App />
    </FirebaseErrorBoundary>
  </React.StrictMode>
);