import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './store';
import { AuthGate, AuthProvider } from './auth';
import './styles.css';

// a file dropped outside the post box must not make the browser navigate away to that file
['dragover', 'drop'].forEach((t) => window.addEventListener(t, (e) => e.preventDefault()));

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AuthGate>
          <AppProvider>
            <App />
          </AppProvider>
        </AuthGate>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
