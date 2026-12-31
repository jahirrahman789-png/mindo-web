import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ChatProvider } from './context/ChatContext';
import { Welcome } from './pages/Welcome';
import { Login } from './pages/Login';
import { Signup } from './pages/Signup';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { Home } from './pages/Home';
import { MindoLogo, MindoWordmarkSVG } from './components/common/MindoLogo';

const AppContent: React.FC = () => {
  const {
    currentPage,
    setCurrentPage,
    resetPasswordToken,
    setResetPasswordToken,
    loginWithGoogle,
    isLoading,
    user,
  } = useAuth();

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-950 text-slate-100 gap-4 select-none">
        <MindoLogo size="lg" glow={true} className="animate-pulse" />
        <div className="text-center flex flex-col items-center gap-1">
          <MindoWordmarkSVG className="h-7 w-auto" />
          <p className="text-[11px] text-cyan-400">"Understand Minds, Connect Hearts."</p>
        </div>
      </div>
    );
  }

  // If user is not authenticated or navigated to auth pages
  if (!user || currentPage !== 'home') {
    if (currentPage === 'login') {
      return (
        <Login
          onBack={() => setCurrentPage('welcome')}
          onForgotPassword={() => setCurrentPage('forgot-password')}
          onForgotUsername={() => setCurrentPage('forgot-username')}
        />
      );
    }

    if (currentPage === 'signup') {
      return <Signup onBack={() => setCurrentPage('welcome')} />;
    }

    if (currentPage === 'forgot-password') {
      return (
        <ForgotPassword
          initialMode="password"
          onBackToLogin={() => setCurrentPage('login')}
          onEnterResetToken={() => {
            setResetPasswordToken(null);
            setCurrentPage('reset-password');
          }}
        />
      );
    }

    if (currentPage === 'forgot-username') {
      return (
        <ForgotPassword
          initialMode="username"
          onBackToLogin={() => setCurrentPage('login')}
          onEnterResetToken={() => {
            setResetPasswordToken(null);
            setCurrentPage('reset-password');
          }}
        />
      );
    }

    if (currentPage === 'reset-password') {
      return (
        <ResetPassword
          token={resetPasswordToken || ''}
          onSuccess={() => {
            setResetPasswordToken(null);
            setCurrentPage('login');
          }}
          onRequestNewLink={() => {
            setResetPasswordToken(null);
            setCurrentPage('forgot-password');
          }}
          onBackToLogin={() => {
            setResetPasswordToken(null);
            setCurrentPage('login');
          }}
        />
      );
    }

    // Default to the new Welcome Screen with Create Account and Login options
    return (
      <Welcome
        onCreateAccount={() => setCurrentPage('signup')}
        onLogin={() => setCurrentPage('login')}
        onGoogleSignIn={async () => {
          try {
            await loginWithGoogle();
          } catch (err) {
            console.error('Google sign in error:', err);
          }
        }}
        isLoading={isLoading}
      />
    );
  }

  return (
    <ChatProvider>
      <Home />
    </ChatProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
