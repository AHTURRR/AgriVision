import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Navbar from './components/layout/Navbar';
import BottomNav from './components/layout/BottomNav';
import { AiAnalysisSubNav } from './components/AiAnalysisSubNav';
import { AiAgentDrawer } from './components/AiAgentDrawer';
import { PwaInstallBanner } from './components/PwaInstallBanner';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import FieldCondition from './pages/FieldCondition';
import Diagnosis from './pages/Diagnosis';
import History from './pages/History';
import DiagnosisDetail from './pages/DiagnosisDetail';
import Encyclopedia from './pages/Encyclopedia';
import Profile from './pages/Profile';
import { AgentTone } from './types';
import { Bot, Loader2 } from 'lucide-react';

// Protected Route Component
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F0FDF4]">
        <Loader2 className="w-10 h-10 text-[#14532D] animate-spin" />
        <p className="text-sm font-semibold text-[#14532D]">Memuat AgriVision...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

// Guest Route Component (redirects to home if already logged in)
const GuestRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F0FDF4]">
        <Loader2 className="w-10 h-10 text-[#14532D] animate-spin" />
        <p className="text-sm font-semibold text-[#14532D]">Memuat AgriVision...</p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

const AppRoutes = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const [isAgentOpen, setIsAgentOpen] = useState(false);
  const [agentTone, setAgentTone] = useState<AgentTone>('petani');
  const [agentPrompt, setAgentPrompt] = useState<string | null>(null);

  const openAgent = (prompt?: string) => {
    if (prompt) setAgentPrompt(prompt);
    setIsAgentOpen(true);
  };

  const showAiSubNav =
    isAuthenticated &&
    (location.pathname.startsWith('/diagnosis') || location.pathname.startsWith('/history'));

  return (
    <div className="min-h-screen flex flex-col bg-[#F0FDF4]/40">
      <Navbar onOpenAgent={() => openAgent()} />
      <main className="flex-1 pb-24 md:pb-12">
        {showAiSubNav && <AiAnalysisSubNav />}
        <Routes>
          {/* Guest Routes */}
          <Route
            path="/login"
            element={
              <GuestRoute>
                <Login />
              </GuestRoute>
            }
          />
          <Route
            path="/register"
            element={
              <GuestRoute>
                <Register />
              </GuestRoute>
            }
          />

          {/* Protected Main Routes */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/field"
            element={
              <ProtectedRoute>
                <FieldCondition onOpenAgent={openAgent} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/diagnosis"
            element={
              <ProtectedRoute>
                <Diagnosis />
              </ProtectedRoute>
            }
          />
          <Route
            path="/history"
            element={
              <ProtectedRoute>
                <History />
              </ProtectedRoute>
            }
          />
          <Route
            path="/diagnosis/:id"
            element={
              <ProtectedRoute>
                <DiagnosisDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/encyclopedia"
            element={
              <ProtectedRoute>
                <Encyclopedia onOpenAgent={openAgent} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/education"
            element={<Navigate to="/encyclopedia" replace />}
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile agentTone={agentTone} setAgentTone={setAgentTone} />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Mobile Bottom Navigation */}
      {isAuthenticated && <BottomNav />}

      {/* Floating AI Agent Trigger */}
      {isAuthenticated && !isAgentOpen && (
        <button
          type="button"
          onClick={() => openAgent()}
          className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 h-12 px-4 rounded-full bg-[#14532D] text-white shadow-lg flex items-center gap-2 text-xs font-bold hover:bg-[#166534] transition-colors cursor-pointer"
        >
          <Bot className="w-5 h-5" />
          <span className="hidden sm:inline">Asisten AI</span>
        </button>
      )}

      {isAuthenticated && (
        <AiAgentDrawer
          isOpen={isAgentOpen}
          onClose={() => setIsAgentOpen(false)}
          agentTone={agentTone}
          initialPrompt={agentPrompt}
          onClearInitialPrompt={() => setAgentPrompt(null)}
        />
      )}
      <PwaInstallBanner />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <Router>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </Router>
  );
};

export default App;
