import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, AuthState, MindoTheme, UserSettings } from '../types';
import { authService, LoginCredentials, SignupCredentials } from '../services';
import { tokenStorage } from '../security/tokenStorage';

const DEFAULT_SETTINGS: UserSettings = {
  email: 'aria@mindo.app',
  phone: '+1 (555) 234-5678',
  twoFactorEnabled: false,
  twoFactorMethod: 'email',
  readReceipts: true, // Always on in MINDO
  readReceiptTickColor: '#10b981', // Default green, customizable in settings
  lastSeenVisibility: 'contacts',
  endToEndVerified: true,
  blockedUsersCount: 0,
  mindfulPacing: true,
  soundEnabled: false,
  previewMessage: true,
  desktopNotifications: false,
  theme: 'mindo',
  fontSize: 'default',
  bubbleStyle: 'modern',
  language: 'en',
};

export type AuthPage = 'welcome' | 'login' | 'signup' | 'home' | 'forgot-password' | 'forgot-username' | 'reset-password';

interface AuthContextType extends AuthState {
  currentPage: AuthPage;
  setCurrentPage: (page: AuthPage) => void;
  resetPasswordToken: string | null;
  setResetPasswordToken: (token: string | null) => void;
  login: (credentials: LoginCredentials) => Promise<void>;
  signup: (credentials: SignupCredentials) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<User>) => Promise<void>;
  theme: MindoTheme;
  setTheme: (theme: MindoTheme) => void;
  cycleTheme: () => void;
  settings: UserSettings;
  updateSettings: (updates: Partial<UserSettings>) => void;
  switchAccount: (targetUser: User) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<AuthPage>('welcome');
  const [resetPasswordToken, setResetPasswordToken] = useState<string | null>(null);
  const [theme, setThemeState] = useState<MindoTheme>('mindo');
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const applyThemeClasses = (t: MindoTheme) => {
    const root = document.documentElement;
    const body = document.body;

    root.classList.remove('theme-dark', 'theme-light', 'theme-mindo', 'dark', 'light');
    body.classList.remove('theme-dark', 'theme-light', 'theme-mindo', 'dark', 'light');

    root.setAttribute('data-theme', t);
    body.setAttribute('data-theme', t);

    if (t === 'light') {
      root.classList.add('theme-light', 'light');
      body.classList.add('theme-light', 'light');
    } else if (t === 'dark') {
      root.classList.add('theme-dark', 'dark');
      body.classList.add('theme-dark', 'dark');
    } else {
      // Original MINDO theme (cyan, turquoise, deep blue) - PRESERVED 100%
      root.classList.add('theme-mindo', 'dark');
      body.classList.add('theme-mindo', 'dark');
    }

    // Dynamic Android system navigation & status bar theme synchronization
    try {
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', t === 'light' ? '#ffffff' : t === 'dark' ? '#000000' : '#020617');
      }
    } catch {
      // ignore
    }
  };

  const setTheme = (newTheme: MindoTheme) => {
    setThemeState(newTheme);
    applyThemeClasses(newTheme);
    try {
      localStorage.setItem('mindo_theme', newTheme);
    } catch {
      // ignore
    }
    tokenStorage.setSessionItem('mindo_theme', newTheme);
    setSettings((prev) => ({ ...prev, theme: newTheme }));
  };

  const cycleTheme = () => {
    const order: MindoTheme[] = ['mindo', 'dark', 'light'];
    const nextIdx = (order.indexOf(theme) + 1) % order.length;
    setTheme(order[nextIdx]);
  };

  const updateSettings = (updates: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...updates };
      try {
        localStorage.setItem('mindo_settings', JSON.stringify(next));
      } catch {
        // ignore
      }
      tokenStorage.setSessionItem('mindo_settings', JSON.stringify(next));
      if (updates.theme && updates.theme !== theme) {
        setTheme(updates.theme);
      }
      return next;
    });
  };

  useEffect(() => {
    // Restore cached theme and settings (with localStorage priority for cross-session persistence)
    let cachedTheme: MindoTheme | null = null;
    try {
      cachedTheme = (localStorage.getItem('mindo_theme') as MindoTheme | null) || (tokenStorage.getSessionItem('mindo_theme') as MindoTheme | null);
    } catch {
      cachedTheme = tokenStorage.getSessionItem('mindo_theme') as MindoTheme | null;
    }

    const initialTheme: MindoTheme = cachedTheme && ['dark', 'light', 'mindo'].includes(cachedTheme)
      ? cachedTheme
      : 'mindo';
    setThemeState(initialTheme);
    applyThemeClasses(initialTheme);

    // Cross-tab synchronization listener
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'mindo_theme' && e.newValue && ['mindo', 'dark', 'light'].includes(e.newValue)) {
        const nextT = e.newValue as MindoTheme;
        setThemeState(nextT);
        applyThemeClasses(nextT);
      }
    };
    window.addEventListener('storage', handleStorageChange);

    let cachedSettings: string | null = null;
    try {
      cachedSettings = localStorage.getItem('mindo_settings') || tokenStorage.getSessionItem('mindo_settings');
    } catch {
      cachedSettings = tokenStorage.getSessionItem('mindo_settings');
    }

    if (cachedSettings) {
      try {
        setSettings(JSON.parse(cachedSettings));
      } catch {
        // default
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  useEffect(() => {
    // Check for reset_token or direct recovery route in URL query, path, or hash
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash);
    const urlToken = searchParams.get('reset_token') || searchParams.get('token') || hashParams.get('reset_token') || hashParams.get('token');
    const urlPage = (searchParams.get('page') || '').toLowerCase();
    const pathname = window.location.pathname.toLowerCase();

    const targetRecoveryPage: AuthPage | null =
      urlPage === 'forgot-password' || pathname === '/forgot-password' || pathname === '/recovery'
        ? 'forgot-password'
        : urlPage === 'forgot-username' || pathname === '/forgot-username'
        ? 'forgot-username'
        : null;

    if (urlToken) {
      setResetPasswordToken(urlToken);
      setCurrentPage('reset-password');
    } else if (targetRecoveryPage) {
      setCurrentPage(targetRecoveryPage);
    }

    // Subscribe to real-time user updates across desktop & mobile
    const unsubscribe = authService.onUserChanged((updatedUser) => {
      if (updatedUser) {
        setUser(updatedUser);
      }
    });

    // Check initial user from authService aligned with authoritative server
    const initAuth = async () => {
      try {
        await authService.syncWithServer();
        const current = await authService.getCurrentUser();
        setUser(current);
        if (urlToken) {
          setCurrentPage('reset-password');
        } else if (targetRecoveryPage) {
          setCurrentPage(targetRecoveryPage);
        } else if (current) {
          setCurrentPage('home');
        } else {
          setCurrentPage('welcome');
        }
      } catch (err: unknown) {
        console.error('[MINDO Auth] Init error:', err);
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();

    return () => {
      unsubscribe();
    };
  }, []);

  const login = async (credentials: LoginCredentials) => {
    setIsLoading(true);
    setError(null);
    try {
      const loggedUser = await authService.login(credentials);
      setUser(loggedUser);
      setCurrentPage('home');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to authenticate.';
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (credentials: SignupCredentials) => {
    setIsLoading(true);
    setError(null);
    try {
      const newUser = await authService.signup(credentials);
      setUser(newUser);
      setCurrentPage('home');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to register account.';
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const googleUser = await authService.loginWithGoogle();
      setUser(googleUser);
      setCurrentPage('home');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to sign in with Google.';
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await authService.logout();
      setUser(null);
      setCurrentPage('welcome');
    } catch (err: unknown) {
      console.error('[MINDO Auth] Logout error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const updateProfile = async (updates: Partial<User>) => {
    try {
      const updated = await authService.updateProfile(updates);
      setUser(updated);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update profile.';
      setError(msg);
      throw err;
    }
  };

  const switchAccount = async (targetUser: User) => {
    try {
      const switched = await authService.switchUserAccount(targetUser);
      setUser(switched);
    } catch (err: unknown) {
      console.error('[MINDO Auth] switchAccount error:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        error,
        currentPage,
        setCurrentPage,
        resetPasswordToken,
        setResetPasswordToken,
        login,
        signup,
        loginWithGoogle,
        logout,
        updateProfile,
        switchAccount,
        theme,
        setTheme,
        cycleTheme,
        settings,
        updateSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
