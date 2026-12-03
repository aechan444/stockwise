import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { Toaster } from 'sonner';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { AlertsProvider } from './context/AlertsContext';
import { CartProvider } from './context/CartContext';
import './index.css';

// StrictMode is intentionally off: its double mount in development makes the camera start twice.
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider>
      <AlertsProvider>
        <CartProvider>
          <App />
          <Toaster position="top-right" richColors closeButton />
        </CartProvider>
      </AlertsProvider>
    </AuthProvider>
  </BrowserRouter>,
);
