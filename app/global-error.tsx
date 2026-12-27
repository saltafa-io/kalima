'use client';

import React, { useEffect } from 'react';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('Kalima global error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.25rem',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
          background: '#faf7f2',
          color: '#1f1b16',
        }}
      >
        <main
          style={{
            maxWidth: '24rem',
            width: '100%',
            background: '#ffffff',
            border: '1px solid #e4dacb',
            borderRadius: '1.5rem',
            padding: '2rem 1.5rem',
            textAlign: 'center',
            boxShadow: '0 10px 28px -12px rgba(31, 27, 22, 0.1)',
          }}
        >
          <div
            style={{
              width: '3.5rem',
              height: '3.5rem',
              margin: '0 auto 1rem',
              borderRadius: '1rem',
              background: '#0f5132',
              color: '#faf7f2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2rem',
              fontWeight: 700,
            }}
            aria-hidden="true"
          >
            ك
          </div>
          <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.375rem' }}>
            Something went wrong
          </h1>
          <p
            style={{
              margin: '0 0 1.25rem',
              fontSize: '0.9375rem',
              lineHeight: 1.55,
              color: '#53493d',
            }}
          >
            Please try again — your saved progress and offline audio stay intact.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              border: 0,
              borderRadius: '9999px',
              background: '#0f5132',
              color: '#ffffff',
              fontSize: '0.9375rem',
              fontWeight: 600,
              padding: '0.75rem 1.5rem',
              minHeight: '44px',
              cursor: 'pointer',
            }}
          >
            Reload Kalima
          </button>
        </main>
      </body>
    </html>
  );
}
