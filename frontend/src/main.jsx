import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { configureAmplifyAuth } from './services/authService';
import './index.css';
import App from './App';

configureAmplifyAuth();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
