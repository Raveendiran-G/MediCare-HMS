import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setAccessToken } from '../services/api';
import { prefetchDashboard, clearDashboardCache } from '../services/dashboardCache';

export type UserRole =
  | 'Super Admin'
  | 'Hospital Admin'
  | 'Doctor'
  | 'Receptionist'
  | 'Nurse'
  | 'Pharmacist'
  | 'Laboratory Technician'
  | 'Accountant'
  | 'Patient';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  profileImage: string;
  isActive: boolean;
  hospitalId: string;
  patientProfileId?: string | null;
  patientCode?: string | null;
  doctorProfileId?: string | null;
}

export interface HospitalBranding {
  hospitalName: string;
  tagline: string;
  logoUrl: string;
  currencySymbol: string;
  taxRate: number;
  taxLabel: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  hospital: HospitalBranding;
  databaseMode: 'mongodb_atlas' | 'local_document_store';
  requiresInitialSetup: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  registerPatient: (payload: Record<string, any>) => Promise<AuthUser>;
  setupAdmin: (payload: Record<string, any>) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const DEFAULT_HOSPITAL: HospitalBranding = {
  hospitalName: 'MediCare HMS',
  tagline: 'Hospital Management System',
  logoUrl: '',
  currencySymbol: '₹',
  taxRate: 5,
  taxLabel: 'GST',
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [hospital, setHospital] = useState<HospitalBranding>(DEFAULT_HOSPITAL);
  const [databaseMode, setDatabaseMode] = useState<'mongodb_atlas' | 'local_document_store'>('local_document_store');
  const [requiresInitialSetup, setRequiresInitialSetup] = useState(false);
  const [loading, setLoading] = useState(true);

  const bootstrap = useCallback(async () => {
    try {
      // Run setup-status and session refresh in parallel to eliminate sequential waterfall
      const [statusResult, refreshResult] = await Promise.allSettled([
        api.get('/auth/setup-status'),
        api.post('/auth/refresh'),
      ]);

      let needsSetup = false;
      if (statusResult.status === 'fulfilled') {
        const statusData = statusResult.value.data;
        needsSetup = Boolean(statusData.requiresInitialSetup);
        setRequiresInitialSetup(needsSetup);
        setDatabaseMode(statusData.databaseMode || 'local_document_store');
        if (statusData.hospital) {
          setHospital({ ...DEFAULT_HOSPITAL, ...statusData.hospital });
        }
      }

      if (!needsSetup && refreshResult.status === 'fulfilled') {
        const { accessToken, user: nextUser } = refreshResult.value.data;
        setAccessToken(accessToken);
        setUser(nextUser);
        if (nextUser && nextUser.role !== 'Patient') {
          prefetchDashboard();
        }
      } else {
        setAccessToken(null);
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    if (res.data.user?.role !== 'Patient') {
      prefetchDashboard();
    }
    return res.data.user as AuthUser;
  };

  const registerPatient = async (payload: Record<string, any>) => {
    const res = await api.post('/auth/register', payload);
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    return res.data.user as AuthUser;
  };

  const setupAdmin = async (payload: Record<string, any>) => {
    const res = await api.post('/auth/setup-admin', payload);
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    setRequiresInitialSetup(false);
    prefetchDashboard();
    api
      .get('/auth/setup-status')
      .then((statusRes) => {
        if (statusRes.data.hospital) {
          setHospital({ ...DEFAULT_HOSPITAL, ...statusRes.data.hospital });
        }
      })
      .catch(() => {});
    return res.data.user as AuthUser;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
      clearDashboardCache();
    }
  };

  const refreshAuth = async () => {
    const [meRes, statusRes] = await Promise.all([api.get('/auth/me'), api.get('/auth/setup-status')]);
    setUser(meRes.data.user);
    if (statusRes.data.hospital) {
      setHospital({ ...DEFAULT_HOSPITAL, ...statusRes.data.hospital });
    }
  };

  const hasRole = (...roles: UserRole[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        hospital,
        databaseMode,
        requiresInitialSetup,
        loading,
        login,
        registerPatient,
        setupAdmin,
        logout,
        refreshAuth,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
