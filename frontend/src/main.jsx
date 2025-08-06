import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { HelmetProvider } from 'react-helmet-async';
import { UPITransactionsProvider } from './context/UPITransactionsContext';

createRoot(document.getElementById('root')).render(
  <HelmetProvider>
    <UPITransactionsProvider>
    <App />
    </UPITransactionsProvider>
  </HelmetProvider>
)
