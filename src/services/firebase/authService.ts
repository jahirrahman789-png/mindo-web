import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile as fbUpdateProfile,
  signInWithPopup,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { User } from '../../types';
import { tokenStorage } from '../../security/tokenStorage';
import { firebaseAuth, firestoreDb, googleAuthProvider, isFirebaseConfigured } from './firebaseConfig';
import { verificationService } from '../api/verificationService';
import { apiFetch, clearAuthSessionToken } from '../../utils/apiBase';

export interface LoginCredentials {
  identifier?: string; // username OR email
  email?: string; // backwards compatibility
  password?: string;
}

export interface SignupCredentials {
  name: string;
  email: string;
  username: string; // Mandatory unique username like Instagram
  password?: string;
  avatar?: string;
  bio?: string;
  phone?: string;
  twoFactorEnabled?: boolean;
  twoFactorMethod?: 'email' | 'phone';
}

export interface IAuthService {
  login(credentials: LoginCredentials): Promise<User>;
  signup(credentials: SignupCredentials): Promise<User>;
  loginWithGoogle(): Promise<User>;
  logout(): Promise<void>;
  getCurrentUser(): Promise<User | null>;
  updateProfile(updates: Partial<User>): Promise<User>;
  switchUserAccount(targetUser: User): Promise<User>;
  findAccountByIdentifier(identifier: string): User | null;
  verifyCredentials(identifier: string, password: string): Promise<User>;
  setAccountPassword(identifier: string, newPassword: string): void;
  updateFirebasePassword(email: string, newPassword: string): Promise<void>;
  syncWithServer(): Promise<void>;
  onUserChanged(listener: (user: User | null) => void): () => void;
}

// Initial registered default users for MINDO foundation
const INITIAL_ACCOUNTS: User[] = [
  {
    id: 'usr_mindo_core_1',
    name: 'Aria Thorne',
    username: 'ariathorne',
    email: 'aria@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Reflecting on creative ideas 🌿',
    presence: 'online',
    bio: 'Mindful product designer. Exploring how technology can build deeper emotional resonance.',
    phone: '+1 (555) 234-5678',
    joinedAt: '2026-01-15T08:00:00Z',
    twoFactorEnabled: false,
    twoFactorMethod: 'email',
    isEmailVerified: true,
  },
  {
    id: 'usr_account_2',
    name: 'Elena Rostova',
    username: 'elena_r',
    email: 'elena@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Listening with intent 🎧',
    presence: 'online',
    bio: 'Cognitive psychologist & writer. Passionate about intentional human connection.',
    phone: '+1 (555) 987-6543',
    joinedAt: '2026-01-20T10:30:00Z',
    twoFactorEnabled: false,
    twoFactorMethod: 'email',
    isEmailVerified: true,
  },
  {
    id: 'usr_contact_2',
    name: 'Marcus Vance',
    username: 'marcus_v',
    email: 'marcus@mindo.app',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Practicing digital balance 🌱',
    presence: 'away',
    bio: 'Mindfulness coach & architect.',
    phone: '+1 (555) 345-6789',
    joinedAt: '2026-02-01T14:15:00Z',
    twoFactorEnabled: false,
    twoFactorMethod: 'email',
    isEmailVerified: true,
    role: 'user',
  },
  {
    id: 'usr_jahir_1',
    name: 'Jahir Rahman',
    username: 'jahir1223',
    email: 'jahirrahman789@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    statusMessage: 'Building mindful connections 🌱',
    presence: 'online',
    bio: 'Administrator at MINDO.',
    phone: '+1 (555) 234-5678',
    joinedAt: '2026-01-10T08:00:00Z',
    twoFactorEnabled: false,
    twoFactorMethod: 'email',
    isEmailVerified: true,
    role: 'admin',
  },
];

class AuthService implements IAuthService {
  private currentUser: User | null = null;
  private registeredUsers: Map<string, User> = new Map();
  private readonly STORAGE_USER_KEY = 'current_user_profile';
  private readonly STORAGE_ACCOUNTS_KEY = 'mindo_registered_accounts_db';

  constructor() {
    this.initDatabase();
    this.restoreSession();
  }

  private userChangedListeners: Set<(user: User | null) => void> = new Set();

  onUserChanged(listener: (user: User | null) => void): () => void {
    this.userChangedListeners.add(listener);
    return () => this.userChangedListeners.delete(listener);
  }

  private notifyUserChanged(user: User | null): void {
    this.userChangedListeners.forEach((fn) => {
      try {
        fn(user);
      } catch {
        // ignore
      }
    });
  }

  private persistCurrentUser(): void {
    if (!this.currentUser) return;
    tokenStorage.setSessionItem(this.STORAGE_USER_KEY, JSON.stringify(this.currentUser));
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(this.STORAGE_USER_KEY, JSON.stringify(this.currentUser));
        localStorage.setItem('mindo_current_user', JSON.stringify(this.currentUser));
      }
    } catch {
      // ignore
    }
  }

  private initDatabase(): void {
    // Seed initial users into memory (safe accounts preserved)
    INITIAL_ACCOUNTS.forEach((u) => {
      this.registeredUsers.set(u.id, u);
      verificationService.registerUsername(u.username);
    });

    // Ensure jahir1223 and jahirrahman both have registered aliases
    verificationService.registerUsername('jahir1223');
    verificationService.registerUsername('jahirrahman');

    // Load persisted accounts from local storage, sanitizing any stale usernames
    try {
      const stored = localStorage.getItem(this.STORAGE_ACCOUNTS_KEY);
      if (stored) {
        const list: User[] = JSON.parse(stored);
        list.forEach((u) => {
          // Align Jahir Rahman's username strictly to jahir1223
          if (
            u.id === 'usr_jahir_1' ||
            u.email?.toLowerCase() === 'jahirrahman789@gmail.com' ||
            u.username?.toLowerCase() === 'jahirrahman'
          ) {
            u.username = 'jahir1223';
            u.role = 'admin';
          }
          this.registeredUsers.set(u.id, u);
          verificationService.registerUsername(u.username);
        });
      }
    } catch {
      // ignore
    }

    // Clean up any obsolete plain-text passwords stored in older sessions
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.removeItem('mindo_accounts_passwords_db');
      }
    } catch {
      // ignore
    }

    // Synchronize authoritative server accounts across Desktop, Mobile, and Tablet
    if (typeof window !== 'undefined') {
      this.syncWithServer().catch(() => {});
    }
  }

  /**
   * Authoritative Cross-Platform Server Synchronization
   * Fetches latest authoritative users from /api/auth/users (users-db.json)
   * and aligns desktop and mobile sessions in real time without creating accounts or deleting data.
   */
  async syncWithServer(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      const serverUsers = await verificationService.getServerUsers();
      if (Array.isArray(serverUsers) && serverUsers.length > 0) {
        let currentUserUpdated = false;

        serverUsers.forEach((su) => {
          const existing = this.registeredUsers.get(su.id);
          const isAdmin =
            su.email?.toLowerCase() === 'jahirrahman789@gmail.com' ||
            su.username?.toLowerCase() === 'jahir1223' ||
            su.username?.toLowerCase() === 'jahirrahman' ||
            su.role === 'admin';

          const mappedUser: User = {
            id: su.id,
            name: su.name,
            username: su.username,
            email: su.email,
            avatar: existing?.avatar || su.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
            presence: su.presence || existing?.presence || 'offline',
            role: isAdmin ? 'admin' : (su.role || 'user'),
            joinedAt: su.createdAt || existing?.joinedAt || new Date().toISOString(),
            statusMessage: su.statusMessage || existing?.statusMessage || 'Mindful presence on MINDO ✨',
            bio: su.bio !== undefined ? su.bio : (existing?.bio || ''),
            phone: su.phone !== undefined ? su.phone : (existing?.phone || ''),
            twoFactorEnabled: su.twoFactorEnabled ?? existing?.twoFactorEnabled ?? false,
            twoFactorMethod: su.twoFactorMethod || existing?.twoFactorMethod || 'email',
            isEmailVerified: true,
          };
          this.registeredUsers.set(su.id, mappedUser);
          verificationService.registerUsername(su.username);

          // If current logged-in user matches this server record, update session immediately
          if (
            this.currentUser &&
            (this.currentUser.id === su.id ||
              (su.email && this.currentUser.email?.toLowerCase() === su.email.toLowerCase()))
          ) {
            this.currentUser = {
              ...this.currentUser,
              name: mappedUser.name,
              username: mappedUser.username,
              email: mappedUser.email,
              role: mappedUser.role,
              bio: mappedUser.bio || this.currentUser.bio,
              statusMessage: mappedUser.statusMessage || this.currentUser.statusMessage,
              twoFactorEnabled: mappedUser.twoFactorEnabled,
              twoFactorMethod: mappedUser.twoFactorMethod,
              avatar: this.currentUser.avatar || mappedUser.avatar,
            };
            currentUserUpdated = true;
          }
        });

        this.persistAccounts();

        if (currentUserUpdated && this.currentUser) {
          this.persistCurrentUser();
          this.notifyUserChanged(this.currentUser);
        }
      }
    } catch (e) {
      console.warn('[MINDO Auth] syncWithServer warning:', e);
    }
  }

  private persistAccounts(): void {
    try {
      const list = Array.from(this.registeredUsers.values());
      localStorage.setItem(this.STORAGE_ACCOUNTS_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  private restoreSession(): void {
    let cached = tokenStorage.getSessionItem(this.STORAGE_USER_KEY);
    if (!cached && typeof window !== 'undefined' && window.localStorage) {
      cached = localStorage.getItem(this.STORAGE_USER_KEY) || localStorage.getItem('mindo_current_user');
    }

    if (cached) {
      try {
        let parsed: User = JSON.parse(cached);
        // Cleanse any outdated username for Jahir Rahman
        if (
          parsed.id === 'usr_jahir_1' ||
          parsed.email?.toLowerCase() === 'jahirrahman789@gmail.com' ||
          parsed.username?.toLowerCase() === 'jahirrahman'
        ) {
          parsed.username = 'jahir1223';
          parsed.role = 'admin';
        }

        // Refresh with latest saved data in registeredUsers if present (keeps custom avatar!)
        let latest = this.registeredUsers.get(parsed.id) || parsed;
        if (
          latest.id === 'usr_jahir_1' ||
          latest.email?.toLowerCase() === 'jahirrahman789@gmail.com' ||
          latest.username?.toLowerCase() === 'jahirrahman'
        ) {
          latest.username = 'jahir1223';
          latest.role = 'admin';
        }

        // Check for specific persisted avatar override in local storage
        if (typeof window !== 'undefined' && window.localStorage) {
          const customAvatar =
            localStorage.getItem(`mindo_user_avatar_${latest.id}`) ||
            (latest.email ? localStorage.getItem(`mindo_user_avatar_${latest.email.toLowerCase()}`) : null);
          if (customAvatar) {
            latest = { ...latest, avatar: customAvatar };
            this.registeredUsers.set(latest.id, latest);
          }
        }
        this.currentUser = latest;
        this.persistCurrentUser();
      } catch {
        this.currentUser = null;
      }
    } else {
      this.currentUser = null;
    }
  }

  private mapFirebaseUser(fbUser: FirebaseUser, extra?: Partial<User>): User {
    const rawUsername = extra?.username || (fbUser.displayName || 'mindo_user').toLowerCase().replace(/\s+/g, '_');
    return {
      id: fbUser.uid,
      name: fbUser.displayName || extra?.name || 'Mindful Member',
      username: rawUsername,
      email: fbUser.email || '',
      avatar: fbUser.photoURL || extra?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      presence: 'online',
      statusMessage: extra?.statusMessage || 'Mindful presence 🌿',
      bio: extra?.bio || 'Exploring intentional connection on MINDO.',
      joinedAt: new Date().toISOString(),
      twoFactorEnabled: extra?.twoFactorEnabled ?? false,
      twoFactorMethod: extra?.twoFactorMethod ?? 'email',
      phone: extra?.phone || '+1 (555) 234-5678',
      isEmailVerified: true,
    };
  }

  findAccountByIdentifier(identifier: string): User | null {
    const clean = identifier.trim().toLowerCase().replace(/^@/, '');
    for (const user of this.registeredUsers.values()) {
      if (
        user.email?.toLowerCase() === clean ||
        user.username?.toLowerCase() === clean ||
        ((clean === 'jahir1223' || clean === 'jahirrahman' || clean === 'jahir') &&
          user.email?.toLowerCase() === 'jahirrahman789@gmail.com')
      ) {
        return user;
      }
    }
    return null;
  }

  async verifyCredentials(identifier: string, password: string): Promise<User> {
    const clean = identifier.trim().toLowerCase().replace(/^@/, '');
    if (!clean) {
      throw new Error('Please enter your email or username.');
    }
    if (!password) {
      throw new Error('Please enter your password.');
    }

    // Resolve identifier to account record and registered email
    const existing = this.findAccountByIdentifier(clean);
    const targetEmail = existing?.email || (clean.includes('@') ? clean : null);

    // 1. Direct Firebase Auth verification when configured
    if (isFirebaseConfigured() && firebaseAuth && targetEmail) {
      try {
        const userCred = await signInWithEmailAndPassword(firebaseAuth, targetEmail, password);
        const mapped = this.mapFirebaseUser(userCred.user, existing ? { ...existing } : undefined);
        return mapped;
      } catch (fbErr: unknown) {
        const code = (fbErr as { code?: string })?.code;
        if (
          code === 'auth/wrong-password' ||
          code === 'auth/invalid-credential' ||
          code === 'auth/invalid-login-credentials'
        ) {
          throw new Error('Incorrect password. Please verify your credentials and try again.');
        }
        if (code !== 'auth/user-not-found') {
          console.warn('[MINDO Firebase Auth] Verification notice for code:', code);
        }
      }
    }

    // 2. Authoritative backend server verification (never blocked by stale in-memory maps)
    const serverResult = await verificationService.verifyCredentialsOnServer(clean, password);
    if (!serverResult.valid || !serverResult.user) {
      throw new Error(serverResult.error || 'Incorrect password. Please verify your credentials and try again.');
    }

    // Synchronize local cache with authenticated record
    const verifiedUser: User = {
      ...serverResult.user,
      presence: existing?.presence || 'online',
    };
    this.registeredUsers.set(verifiedUser.id, verifiedUser);
    return verifiedUser;
  }

  setAccountPassword(identifier: string, _newPassword: string): void {
    // Passwords are never stored in browser memory or plain text localStorage.
    // Trigger real-time cross-platform synchronization with authoritative server.
    this.syncWithServer().catch(() => {});
  }

  /**
   * Update password in Firebase Authentication directly
   * Ensures Firebase password reset actually updates the user's Firebase Auth password
   * without creating duplicate accounts.
   */
  async updateFirebasePassword(email: string, newPassword: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();

    // 1. Firebase Authentication Update
    if (isFirebaseConfigured() && firebaseAuth) {
      try {
        // A. If user is currently signed in to Firebase Auth with this email, update directly:
        if (firebaseAuth.currentUser && firebaseAuth.currentUser.email?.toLowerCase() === cleanEmail) {
          const { updatePassword: fbUpdatePassword } = await import('firebase/auth');
          await fbUpdatePassword(firebaseAuth.currentUser, newPassword);
          console.info('[MINDO Firebase Auth] Password successfully updated on active Firebase Auth user session.');
          return;
        }

        // B. If user does not exist in Firebase Auth yet, provision their Firebase Auth account with newPassword
        // Zero duplicate database accounts created!
        try {
          await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, newPassword);
          console.info('[MINDO Firebase Auth] Created and synchronized Firebase Auth credential with new password.');
          return;
        } catch (createErr: unknown) {
          const code = (createErr as { code?: string })?.code;
          if (code === 'auth/email-already-in-use') {
            console.info('[MINDO Firebase Auth] Account already exists in Firebase Auth.');
          }
        }
      } catch (err) {
        console.warn('[MINDO Firebase Auth] Firebase password update notice:', err);
      }
    }

    // 2. Synchronize memory state
    const existing = this.findAccountByIdentifier(cleanEmail);
    if (existing) {
      this.registeredUsers.set(existing.id, { ...existing });
      this.persistAccounts();
    }
  }

  async login(credentials: LoginCredentials): Promise<User> {
    const rawIdentifier = (credentials.identifier || credentials.email || '').trim();
    const clean = rawIdentifier.toLowerCase().replace(/^@/, '');
    const password = (credentials.password || '').trim();

    if (!clean) {
      throw new Error('Please enter your email or username.');
    }
    if (!password) {
      throw new Error('Please enter your password.');
    }

    // Resolve identifier (username or email) to account
    const existing = this.findAccountByIdentifier(clean);
    const targetEmail = existing?.email || (clean.includes('@') ? clean : null);

    // 1. Direct Firebase Auth Login
    if (isFirebaseConfigured() && firebaseAuth && targetEmail) {
      try {
        const userCred = await signInWithEmailAndPassword(
          firebaseAuth,
          targetEmail,
          password
        );
        // Also obtain backend Bearer sessionToken when backend is reachable
        await verificationService.loginOnServer(clean, password).catch(() => {});
        const mapped = this.mapFirebaseUser(userCred.user, existing ? { ...existing } : undefined);
        this.currentUser = { ...mapped, presence: 'online', lastSeen: new Date().toISOString() };
        this.registeredUsers.set(this.currentUser.id, this.currentUser);
        this.persistAccounts();
        this.persistCurrentUser();
        this.notifyUserChanged(this.currentUser);
        return this.currentUser;
      } catch (err: unknown) {
        const fbError = err as { code?: string; message?: string };
        if (
          fbError?.code === 'auth/wrong-password' ||
          fbError?.code === 'auth/invalid-credential' ||
          fbError?.code === 'auth/invalid-login-credentials'
        ) {
          throw new Error('Incorrect password. Please verify your credentials and try again.');
        }
        if (fbError?.code !== 'auth/user-not-found') {
          console.warn('[MINDO Firebase Auth] Direct login fallback notice:', fbError?.code);
        }
      }
    }

    // 2. Authoritative Backend Server Login (issues Bearer sessionToken + verifies scrypt credentials)
    const serverResult = await verificationService.loginOnServer(clean, password);
    if (!serverResult.success || !serverResult.user) {
      throw new Error(serverResult.error || 'Incorrect password. Please verify your credentials and try again.');
    }

    let userToLogin: User = {
      ...serverResult.user,
      presence: 'online',
      lastSeen: new Date().toISOString(),
    };

    // Custom avatar preservation
    if (typeof window !== 'undefined' && window.localStorage) {
      const customAvatar =
        localStorage.getItem(`mindo_user_avatar_${userToLogin.id}`) ||
        (userToLogin.email ? localStorage.getItem(`mindo_user_avatar_${userToLogin.email.toLowerCase()}`) : null);
      if (customAvatar) {
        userToLogin.avatar = customAvatar;
      }
    }

    this.currentUser = userToLogin;
    this.registeredUsers.set(this.currentUser.id, this.currentUser);
    this.persistAccounts();
    this.persistCurrentUser();
    this.notifyUserChanged(this.currentUser);

    // Auto-provision Firebase Auth credential if Firebase is configured but user wasn't registered in Firebase Auth yet
    if (isFirebaseConfigured() && firebaseAuth && targetEmail) {
      try {
        await createUserWithEmailAndPassword(firebaseAuth, targetEmail, password);
      } catch {
        // Ignored if user already exists in Firebase Auth
      }
    }

    return this.currentUser;
  }

  async signup(credentials: SignupCredentials): Promise<User> {
    const rawUsername = credentials.username.trim();
    if (!rawUsername) {
      throw new Error('Please choose a username.');
    }

    const cleanEmail = credentials.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    // 1. MANDATORY UNIQUE USERNAME CHECK:
    const availability = await verificationService.checkUsernameAvailability(rawUsername);
    if (!availability.available) {
      throw new Error(availability.error || 'Username Already Taken! Please Choose Another Username.');
    }

    // 2. MANDATORY UNIQUE EMAIL CHECK:
    const emailAvailability = await verificationService.checkEmailAvailability(cleanEmail);
    if (!emailAvailability.available) {
      throw new Error(emailAvailability.error || 'This email is already registered. Please sign in or use Forgot Password.');
    }

    // Double check local registry in case of case-insensitive conflict
    const existingUsername = this.findAccountByIdentifier(rawUsername);
    if (existingUsername) {
      throw new Error('Username Already Taken! Please Choose Another Username.');
    }
    const existingEmail = this.findAccountByIdentifier(cleanEmail);
    if (existingEmail) {
      throw new Error('This email is already registered. Please sign in or use Forgot Password.');
    }

    // 3. Register user on Authoritative Backend Server to guarantee durable cross-device persistence
    const serverRes = await verificationService.registerUserOnServer({
      name: credentials.name,
      username: rawUsername.toLowerCase(),
      email: cleanEmail,
      password: credentials.password,
      avatar: credentials.avatar,
      bio: credentials.bio,
      phone: credentials.phone,
    });
    if (!serverRes.success || !serverRes.user) {
      throw new Error(serverRes.error || 'Account registration failed. Please try again.');
    }
    const serverAssignedId: string = serverRes.user.id;
    const isAdmin = cleanEmail === 'jahirrahman789@gmail.com' || rawUsername.toLowerCase() === 'jahirrahman';

    if (isFirebaseConfigured() && firebaseAuth && credentials.password) {
      try {
        const userCred = await createUserWithEmailAndPassword(
          firebaseAuth,
          credentials.email,
          credentials.password
        );
        if (credentials.name || credentials.avatar) {
          await fbUpdateProfile(userCred.user, {
            displayName: credentials.name,
            photoURL: credentials.avatar,
          });
        }
        const mapped = this.mapFirebaseUser(userCred.user, {
          name: credentials.name,
          username: rawUsername.toLowerCase(),
          avatar: credentials.avatar,
          bio: credentials.bio,
          phone: credentials.phone,
          role: isAdmin ? 'admin' : 'user',
        });
        this.currentUser = mapped;
        this.registeredUsers.set(mapped.id, mapped);
        verificationService.registerUsername(mapped.username);
        this.persistAccounts();
        tokenStorage.setSessionItem(this.STORAGE_USER_KEY, JSON.stringify(mapped));
        return mapped;
      } catch (err: unknown) {
        console.warn('[MINDO Firebase Auth] Cloud signup error, falling back to local registry:', err);
      }
    }

    const assignedId = serverAssignedId;
    const newUser: User = {
      id: assignedId,
      name: credentials.name,
      username: rawUsername.toLowerCase(),
      email: cleanEmail,
      avatar: credentials.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      statusMessage: 'Connecting hearts with MINDO ✨',
      presence: 'online',
      bio: credentials.bio || 'Exploring mindful conversations on MINDO.',
      phone: credentials.phone || '',
      joinedAt: new Date().toISOString(),
      twoFactorEnabled: credentials.twoFactorEnabled ?? false,
      twoFactorMethod: credentials.twoFactorMethod ?? 'email',
      isEmailVerified: true,
      role: isAdmin ? 'admin' : 'user',
    };

    this.registeredUsers.set(newUser.id, newUser);
    verificationService.registerUsername(newUser.username);
    this.persistAccounts();

    this.currentUser = newUser;
    tokenStorage.setSessionItem(this.STORAGE_USER_KEY, JSON.stringify(newUser));
    return newUser;
  }

  async loginWithGoogle(): Promise<User> {
    if (isFirebaseConfigured() && firebaseAuth) {
      try {
        const cred = await signInWithPopup(firebaseAuth, googleAuthProvider);
        const mapped = this.mapFirebaseUser(cred.user);
        this.currentUser = mapped;
        this.registeredUsers.set(mapped.id, mapped);
        this.persistAccounts();
        tokenStorage.setSessionItem(this.STORAGE_USER_KEY, JSON.stringify(mapped));
        return mapped;
      } catch (err) {
        console.warn('[MINDO Firebase Auth] Google sign in fallback:', err);
      }
    }

    await new Promise((r) => setTimeout(r, 300));
    const googleUser = INITIAL_ACCOUNTS[1];
    this.currentUser = googleUser;
    tokenStorage.setSessionItem(this.STORAGE_USER_KEY, JSON.stringify(googleUser));
    return googleUser;
  }

  async logout(): Promise<void> {
    if (isFirebaseConfigured() && firebaseAuth) {
      try {
        await signOut(firebaseAuth);
      } catch (e) {
        console.warn('Firebase signout error', e);
      }
    }
    this.currentUser = null;
    clearAuthSessionToken();
    tokenStorage.removeSessionItem(this.STORAGE_USER_KEY);
    tokenStorage.clearSession();
  }

  async getCurrentUser(): Promise<User | null> {
    if (this.currentUser) {
      // Reconcile with latest registeredUsers entry
      const latest =
        this.registeredUsers.get(this.currentUser.id) ||
        (this.currentUser.email ? this.findAccountByIdentifier(this.currentUser.email) : null);

      if (
        latest &&
        (latest.username !== this.currentUser.username ||
          latest.name !== this.currentUser.name ||
          latest.role !== this.currentUser.role)
      ) {
        this.currentUser = {
          ...this.currentUser,
          username: latest.username,
          name: latest.name,
          role: latest.role || this.currentUser.role,
        };
        this.persistCurrentUser();
      }
    }
    return this.currentUser;
  }

  async updateProfile(updates: Partial<User>): Promise<User> {
    if (!this.currentUser) throw new Error('No authenticated user');

    // If username is changing, ensure uniqueness
    if (updates.username && updates.username.toLowerCase() !== this.currentUser.username.toLowerCase()) {
      const avail = await verificationService.checkUsernameAvailability(updates.username);
      if (!avail.available) {
        throw new Error(avail.error || 'Username Already Taken! Please Choose Another Username.');
      }
      verificationService.registerUsername(updates.username);
    }

    const updated = { ...this.currentUser, ...updates };

    // If avatar was updated or removed, update persistent keys for resilience
    if (updates.avatar !== undefined) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          if (updates.avatar) {
            localStorage.setItem(`mindo_user_avatar_${updated.id}`, updates.avatar);
            if (updated.email) {
              localStorage.setItem(`mindo_user_avatar_${updated.email.toLowerCase()}`, updates.avatar);
            }
          } else {
            // User explicitly removed their profile picture for a clean white background
            localStorage.removeItem(`mindo_user_avatar_${updated.id}`);
            if (updated.email) {
              localStorage.removeItem(`mindo_user_avatar_${updated.email.toLowerCase()}`);
            }
          }
        }
      } catch {
        // ignore
      }
    }

    // Persist profile updates on authoritative backend server FIRST (fail closed if server/database unavailable)
    const syncRes = await apiFetch('/api/auth/sync-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: updated.name,
        username: updated.username,
        avatar: updated.avatar,
        bio: updated.bio,
        phone: updated.phone,
        statusMessage: updated.statusMessage,
        presence: updated.presence,
        twoFactorEnabled: updated.twoFactorEnabled,
        twoFactorMethod: updated.twoFactorMethod,
      }),
    });
    const syncData = await syncRes.json();
    if (!syncRes.ok) {
      throw new Error(syncData.error || syncData.message || 'Failed to save profile update to server.');
    }

    this.currentUser = updated;
    this.registeredUsers.set(updated.id, updated);
    this.persistAccounts();
    this.persistCurrentUser();
    this.notifyUserChanged(updated);

    // Firestore & Firebase Auth sync if configured
    if (isFirebaseConfigured()) {
      if (firestoreDb) {
        try {
          const userDocRef = doc(firestoreDb, 'users', updated.id);
          await setDoc(userDocRef, updated, { merge: true });
        } catch (e) {
          console.warn('[MINDO Firestore] User profile sync warning:', e);
        }
      }
      if (firebaseAuth?.currentUser) {
        try {
          await fbUpdateProfile(firebaseAuth.currentUser, {
            displayName: updates.name || undefined,
            photoURL: updates.avatar || undefined,
          });
        } catch (e) {
          console.warn('[MINDO Firebase Auth] Profile sync warning:', e);
        }
      }
    }

    return updated;
  }

  async switchUserAccount(targetUser: User): Promise<User> {
    this.currentUser = { ...targetUser, lastSeen: new Date().toISOString() };
    this.registeredUsers.set(targetUser.id, targetUser);
    this.persistAccounts();
    this.persistCurrentUser();
    this.notifyUserChanged(this.currentUser);
    return this.currentUser;
  }
}

export const authService = new AuthService();
