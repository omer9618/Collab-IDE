/**
 * @fileoverview Main Application Root Component (App.jsx).
 *
 * Coordinates top-level authentication bootstrapping, session refresh listeners (NFR-13),
 * global route state (LandingView, AuthView, DashboardView, WorkspaceView),
 * URL parameter deep-linking, global error notifications, and theme synchronization (FR-24).
 *
 * @module App
 */

import React, { useState, useEffect } from 'react';
import LandingView from './components/LandingView';
import AuthView from './components/AuthView';
import DashboardView from './components/DashboardView';
import WorkspaceView from './components/WorkspaceView';
import CollideLogo from './components/CollideLogo';
import { getProfile, getToken, setToken, refreshSession } from './services/api';

export default function App() {
  const [user, setUser] = useState(null);
  const [roomUuid, setRoomUuid] = useState(null);
  const [resetToken, setResetToken] = useState(null);
  const [unauthView, setUnauthView] = useState('landing'); // 'landing' | 'auth'
  const [authInitialTab, setAuthInitialTab] = useState('signin'); // 'signin' | 'signup'
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setRoomUuid(roomParam);
      setUnauthView('auth');
    }

    const resetParam = params.get('resetToken') || params.get('token');
    if (resetParam) {
      setResetToken(resetParam);
      setUnauthView('auth');
    }

    const authParam = params.get('auth');
    if (authParam === 'signin' || authParam === 'signup') {
      setAuthInitialTab(authParam);
      setUnauthView('auth');
    }

    async function checkAuth() {
      try {
        let token = getToken();
        if (!token) {
          token = await refreshSession();
        }

        if (token) {
          const profile = await getProfile();
          setUser(profile);
        }
      } catch {
        setToken(null);
      } finally {
        setLoading(false);
      }
    }
    checkAuth();

    const handleAuthExpired = () => {
      setUser(null);
      setRoomUuid(null);
      setUnauthView('auth');
    };
    window.addEventListener('auth-expired', handleAuthExpired);

    const handleApiError = (e) => {
      setGlobalError(e.detail);
      setTimeout(() => setGlobalError(null), 5000);
    };
    window.addEventListener('api-error', handleApiError);

    return () => {
      window.removeEventListener('auth-expired', handleAuthExpired);
      window.removeEventListener('api-error', handleApiError);
    };
  }, []);

  // Synchronize document theme class for full web UI theming (FR-24)
  useEffect(() => {
    let activeTheme = localStorage.getItem('collabide_theme');
    if (!activeTheme) {
      activeTheme = user?.theme || 'vs-dark';
      localStorage.setItem('collabide_theme', activeTheme);
    }

    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const nextAttr = activeTheme === 'light' ? 'light' : 'dark';
    if (currentTheme !== nextAttr) {
      document.documentElement.classList.add('theme-transition');
      setTimeout(() => {
        document.documentElement.classList.remove('theme-transition');
      }, 280);
    }

    const isLight = activeTheme === 'light';
    if (isLight) {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    }

    if (user && user.theme !== activeTheme) {
      import('./services/api').then(({ updateProfile }) => {
        updateProfile({ theme: activeTheme }).catch(console.error);
      });
    }
  }, [user?.theme]);

  const handleAuthSuccess = (authenticatedUser) => {
    setUser(authenticatedUser);
  };

  const handleRoomSelect = (uuid) => {
    setRoomUuid(uuid);
    const newUrl = `${window.location.origin}${window.location.pathname}?room=${uuid}`;
    window.history.pushState({ path: newUrl }, '', newUrl);
  };

  const handleBackToDashboard = () => {
    setRoomUuid(null);
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.pushState({ path: cleanUrl }, '', cleanUrl);
  };

  const handleUserUpdate = (updatedUser) => {
    setUser((prev) => (prev ? { ...prev, ...updatedUser } : updatedUser));
  };

  const handleLogout = () => {
    setUser(null);
    setRoomUuid(null);
    setUnauthView('landing');
    handleBackToDashboard();
  };

  const handleOpenAuth = (tab = 'signin') => {
    setAuthInitialTab(tab);
    setUnauthView('auth');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBackToLanding = () => {
    setUnauthView('landing');
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState({}, '', cleanUrl);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderContent = () => {
    if (loading) {
      return (
        <div className="min-h-screen w-full flex flex-col items-center justify-center gap-4 bg-[#04040a] text-[#f1f4ff]">
          <CollideLogo size={22} />
          <div className="w-5 h-5 rounded-full border-2 border-[#7b5cff] border-t-transparent animate-spin" />
        </div>
      );
    }

    if (!user) {
      if (unauthView === 'landing' && !resetToken && !roomUuid) {
        return (
          <LandingView
            onStartCoding={() => handleOpenAuth('signup')}
            onSignIn={() => handleOpenAuth('signin')}
          />
        );
      }

      return (
        <AuthView
          onAuthSuccess={handleAuthSuccess}
          initialTab={authInitialTab}
          initialResetToken={resetToken}
          onBackToLanding={!resetToken ? handleBackToLanding : undefined}
          onClearResetToken={() => {
            setResetToken(null);
            const cleanUrl = `${window.location.origin}${window.location.pathname}`;
            window.history.replaceState({}, '', cleanUrl);
          }}
        />
      );
    }

    if (roomUuid) {
      return (
        <WorkspaceView
          user={user}
          roomUuid={roomUuid}
          onBack={handleBackToDashboard}
          onUserUpdate={handleUserUpdate}
          onRoomSelect={handleRoomSelect}
        />
      );
    }

    return (
      <DashboardView
        user={user}
        onRoomSelect={handleRoomSelect}
        onLogout={handleLogout}
        onUserUpdate={handleUserUpdate}
      />
    );
  };

  return (
    <>
      {globalError ? (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] px-4 py-2.5 bg-[#1a0b10]/95 border border-accent-red/40 text-accent-red text-xs font-medium rounded-lg shadow-2xl backdrop-blur-md flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px]">error</span>
          <span>{globalError}</span>
        </div>
      ) : null}
      {renderContent()}
    </>
  );
}
