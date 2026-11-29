import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { lazy, Suspense } from 'react';
const LandingPage = lazy(() => import('./pages/LandingPage'));
import QuoteForm from './pages/QuoteForm';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';

function App() {
  return (
    <Router>
      <Toaster position="top-right" />
      <Suspense fallback={<div className="p-8" role="status">Loading…</div>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/quote" element={<RequireSession><QuoteForm /></RequireSession>} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/dashboard" element={<RequireSession><Dashboard /></RequireSession>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </Router>
  );
}

export default App;

function RequireSession({ children }: { children: React.ReactNode }) { return localStorage.getItem('international_token') ? children : <Navigate to="/login" replace />; }
