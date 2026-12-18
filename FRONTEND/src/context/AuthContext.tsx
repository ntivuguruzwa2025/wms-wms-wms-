import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole, AccountStatus, Location } from '../types';

interface AuthContextType {
  currentUser: User | null;
  authReady: boolean;
  users: User[];
  locations: Location[];
  addLocation: (name: string, description?: string) => Location;
  login: (email: string, roleHint?: UserRole) => boolean;
  logout: () => void;
  registerUser: (userData: Omit<User, 'uid' | 'createdAt'> & { password?: string }) => Promise<void>;
  updateUserStatus: (uid: string, status: AccountStatus) => Promise<void>;
  updateUserCredentials: (uid: string, updatedData: Partial<User>) => Promise<void>;
  updateProfile: (updatedData: Partial<User>) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message?: string }>;
}

const DEFAULT_LOCATIONS: Location[] = [
  { locationId: 'loc_a', name: 'Location A', isActive: true, createdAt: new Date().toISOString() },
  { locationId: 'loc_b', name: 'Location B', isActive: true, createdAt: new Date().toISOString() },
];

const DEFAULT_USERS: User[] = [
  {
    uid: 'u_super_1',
    fullName: 'System Owner (Super Admin)',
    nationalId: '1198080000000001',
    phoneNumber: '0781111111',
    email: 'superadmin@wms.rw',
    role: 'SUPER_ADMIN',
    accountStatus: 'Active',
    createdAt: new Date().toISOString(),
  },
  {
    uid: 'u_admin_1',
    fullName: 'Jean Bosco (Administrator)',
    nationalId: '1198580000000002',
    phoneNumber: '0782222222',
    email: 'admin@wms.rw',
    role: 'ADMIN',
    accountStatus: 'Active',
    createdAt: new Date().toISOString(),
  },
  {
    uid: 'u_capturer_a',
    fullName: 'Marie Claire (Capturer A)',
    nationalId: '1199080000000003',
    phoneNumber: '0783333333',
    email: 'capturera@wms.rw',
    role: 'CAPTURER',
    assignedLocationId: 'loc_a',
    assignedLocationName: 'Location A',
    assignedLocation: 'Location A',
    dailyRate: 5000,
    teamId: 'team_u_capturer_a',
    accountStatus: 'Active',
    createdAt: new Date().toISOString(),
  },
  {
    uid: 'u_capturer_b',
    fullName: 'Patrick Mugabo (Capturer B)',
    nationalId: '1199280000000004',
    phoneNumber: '0784444444',
    email: 'capturerb@wms.rw',
    role: 'CAPTURER',
    assignedLocationId: 'loc_b',
    assignedLocationName: 'Location B',
    assignedLocation: 'Location B',
    dailyRate: 5000,
    teamId: 'team_u_capturer_b',
    accountStatus: 'Active',
    createdAt: new Date().toISOString(),
  },
];

function mergeWithGuaranteedAccounts(list: User[]): User[] {
  const result = Array.isArray(list) ? [...list] : [];
  for (const seed of DEFAULT_USERS) {
    const idx = result.findIndex(
      (u) => u.uid === seed.uid || u.email.toLowerCase() === seed.email.toLowerCase()
    );
    if (idx === -1) {
      result.unshift({ ...seed });
    } else if (seed.role === 'SUPER_ADMIN' || result[idx].role === 'SUPER_ADMIN') {
      result[idx] = {
        ...result[idx],
        role: 'SUPER_ADMIN',
        accountStatus: 'Active',
      };
    } else if (seed.role === 'CAPTURER' && !result[idx].assignedLocationId && seed.assignedLocationId) {
      // Legacy stored demo capturers pre-date locations: backfill from the seed only.
      result[idx] = {
        ...result[idx],
        assignedLocationId: seed.assignedLocationId,
        assignedLocationName: seed.assignedLocationName,
        assignedLocation: seed.assignedLocation,
        dailyRate: result[idx].dailyRate || seed.dailyRate,
        teamId: result[idx].teamId || seed.teamId,
      };
    } else if (seed.role === 'CAPTURER' && result[idx].role === 'CAPTURER') {
      result[idx] = {
        ...result[idx],
        dailyRate: result[idx].dailyRate || seed.dailyRate || 5000,
        teamId: result[idx].teamId || 'team_' + result[idx].uid,
      };
    }
  }
  return result;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Sessions live in memory only. The marker in sessionStorage survives a reload
// of this tab (so we can tell a refresh happened) but never the tab itself.
const SESSION_MARKER = 'wms_session_marker';
const SESSION_ENDED_FLAG = 'wms_session_ended';

function readSessionMarker(): boolean {
  try { return sessionStorage.getItem(SESSION_MARKER) === 'active'; } catch { return false; }
}

function clearStoredSession() {
  try {
    localStorage.removeItem('wms_current_user'); // legacy persisted session
    sessionStorage.removeItem(SESSION_MARKER);
  } catch { /* storage unavailable */ }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Route guards wait for this before rendering, so no protected page (or the
  // login page) is shown while the stored session is being restored.
  const [authReady, setAuthReady] = useState(false);

  const [users, setUsers] = useState<User[]>(() => {
    try {
      const saved = localStorage.getItem('wms_users');
      return saved ? mergeWithGuaranteedAccounts(JSON.parse(saved)) : DEFAULT_USERS;
    } catch {
      return DEFAULT_USERS;
    }
  });

  const [locations, setLocations] = useState<Location[]>(() => {
    try {
      const saved = localStorage.getItem('wms_locations');
      return saved ? JSON.parse(saved) : DEFAULT_LOCATIONS;
    } catch {
      return DEFAULT_LOCATIONS;
    }
  });

  // Never restored from storage: a page load (refresh, new tab, back/forward
  // navigation) always starts signed out and must go through Login again.
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  useEffect(() => {
    const refreshed = readSessionMarker();
    clearStoredSession();
    if (refreshed) {
      // Let the Login page explain why the user has to sign in again.
      try { sessionStorage.setItem(SESSION_ENDED_FLAG, '1'); } catch { /* storage unavailable */ }
    }
    setCurrentUser(null);
    setAuthReady(true);
  }, []);

  useEffect(() => {
    localStorage.setItem('wms_users', JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    localStorage.setItem('wms_locations', JSON.stringify(locations));
  }, [locations]);

  // The signed-in user is deliberately NOT written to localStorage.
  useEffect(() => {
    if (currentUser) localStorage.removeItem('wms_current_user');
  }, [currentUser]);

  const login = (email: string, roleHint?: UserRole): boolean => {
    const cleanEmail = email.trim().toLowerCase();
    const found = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!found) return false;
    if (found.accountStatus === 'Inactive' && found.role !== 'SUPER_ADMIN') return false;
    if (roleHint && found.role !== roleHint) return false;
    const updated: User = {
      ...found,
      accountStatus: found.role === 'SUPER_ADMIN' ? 'Active' : found.accountStatus,
      lastLogin: new Date().toISOString(),
    };
    setCurrentUser(updated);
    setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
    try {
      sessionStorage.setItem(SESSION_MARKER, 'active');
      sessionStorage.removeItem(SESSION_ENDED_FLAG);
    } catch { /* storage unavailable */ }
    return true;
  };

  const logout = () => {
    // Ends the in-memory session and clears anything user-scoped that was left
    // behind, so the next user of this browser cannot inherit this session.
    clearStoredSession();
    try { sessionStorage.removeItem(SESSION_ENDED_FLAG); } catch { /* storage unavailable */ }
    setCurrentUser(null);
  };

  const addLocation = (name: string, description?: string): Location => {
    const clean = name.trim();
    if (!clean) throw new Error('LOCATION_NAME_REQUIRED');
    if (locations.some((l) => l.name.trim().toLowerCase() === clean.toLowerCase())) {
      throw new Error('LOCATION_EXISTS');
    }
    const loc: Location = {
      locationId: 'loc_' + Date.now(),
      name: clean,
      description,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    setLocations((prev) => [...prev, loc]);
    return loc;
  };

  const registerUser = async (userData: Omit<User, 'uid' | 'createdAt'> & { password?: string }) => {
    // Backend-parity guards (also enforced by BACKEND /api/users):
    // - only SUPER_ADMIN/ADMIN may register accounts (when a caller is signed in)
    // - CAPTURER accounts MUST have a valid, active assigned location
    if (currentUser && currentUser.role === 'CAPTURER') {
      throw new Error('CAPTURER_CANNOT_REGISTER');
    }
    if (userData.role === 'CAPTURER') {
      if (!userData.assignedLocationId) {
        throw new Error('LOCATION_REQUIRED');
      }
      const loc = locations.find((l) => l.locationId === userData.assignedLocationId && l.isActive);
      if (!loc) {
        throw new Error('LOCATION_NOT_FOUND');
      }
      const rate = Number(userData.dailyRate ?? 5000);
      if (!Number.isFinite(rate) || rate <= 0) {
        throw new Error('INVALID_DAILY_RATE');
      }
      userData = {
        ...userData,
        assignedLocationName: loc.name,
        assignedLocation: loc.name,
        dailyRate: rate,
      };
    }
    if (users.some((u) => u.email.toLowerCase() === userData.email.trim().toLowerCase())) {
      throw new Error('EMAIL_EXISTS');
    }
    if (userData.nationalId && users.some((u) => u.nationalId === userData.nationalId)) {
      throw new Error('NID_EXISTS');
    }
    const { password: _pw, ...safeUserData } = userData;
    const uid = 'u_' + Date.now();
    const newUser: User = {
      ...safeUserData,
      uid,
      teamId: safeUserData.role === 'CAPTURER' ? 'team_' + uid : safeUserData.teamId,
      dailyRate: safeUserData.role === 'CAPTURER' ? safeUserData.dailyRate : safeUserData.dailyRate,
      createdAt: new Date().toISOString(),
    };
    setUsers((prev) => [...prev, newUser]);
  };

  const updateUserStatus = async (uid: string, status: AccountStatus) => {
    const target = users.find((u) => u.uid === uid);
    if (target?.role === 'SUPER_ADMIN') return;
    setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, accountStatus: status } : u)));
    if (currentUser?.uid === uid) {
      setCurrentUser((prev) => (prev ? { ...prev, accountStatus: status } : null));
    }
  };

  const updateUserCredentials = async (uid: string, updatedData: Partial<User>) => {
    const caller = currentUser;
    // Location assignment is administrators-only. A capturer must never change
    // their own (or anyone's) assigned location — mirrored by BACKEND 403s + audit.
    const touchesLocation =
      updatedData.assignedLocationId !== undefined ||
      updatedData.assignedLocationName !== undefined ||
      updatedData.assignedLocation !== undefined;
    if (touchesLocation && caller?.role === 'CAPTURER') {
      throw new Error('CAPTURER_CANNOT_CHANGE_LOCATION');
    }
    if (caller?.role === 'CAPTURER' && caller.uid !== uid) {
      throw new Error('CAPTURER_EDIT_OWN_ONLY');
    }
    const safeData: Partial<User> = { ...updatedData };
    if (touchesLocation && !(caller?.role === 'SUPER_ADMIN' || caller?.role === 'ADMIN')) {
      delete safeData.assignedLocationId;
      delete safeData.assignedLocationName;
      delete safeData.assignedLocation;
    }
    if (safeData.assignedLocationId) {
      const loc = locations.find((l) => l.locationId === safeData.assignedLocationId);
      if (loc) {
        safeData.assignedLocationName = loc.name;
        safeData.assignedLocation = loc.name;
      }
    }
    setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, ...safeData } : u)));
    if (currentUser?.uid === uid) {
      setCurrentUser((prev) => (prev ? { ...prev, ...safeData } : null));
    }
  };

  const updateProfile = async (updatedData: Partial<User>) => {
    if (!currentUser) return;
    await updateUserCredentials(currentUser.uid, updatedData);
  };

  const changePassword = async (_currentPassword: string, newPassword: string) => {
    if (!newPassword || newPassword.length < 6) {
      return { ok: false, message: 'Password must be at least 6 characters long.' };
    }
    return { ok: true };
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        authReady,
        users,
        locations,
        addLocation,
        login,
        logout,
        registerUser,
        updateUserStatus,
        updateUserCredentials,
        updateProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
