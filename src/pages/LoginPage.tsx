import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeartPulse, ShieldCheck, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, getApiError } from '../services/api';
import hospitalHeroImg from '../assets/images/hospital_login_hero_1796895980594.jpg';
import { toast } from 'react-toastify';

const DEMO_ROLE_ACCOUNTS = [
  { role: 'Hospital Admin', email: 'admin.demo@medicare.local' },
  { role: 'Doctor', email: 'doctor.demo@medicare.local' },
  { role: 'Receptionist', email: 'reception.demo@medicare.local' },
  { role: 'Nurse', email: 'nurse.demo@medicare.local' },
  { role: 'Pharmacist', email: 'pharmacy.demo@medicare.local' },
  { role: 'Lab Tech', email: 'lab.demo@medicare.local' },
  { role: 'Accountant', email: 'accounts.demo@medicare.local' },
  { role: 'Patient', email: 'patient.demo@medicare.local' },
];

export default function LoginPage() {
  const { requiresInitialSetup, hospital, login, registerPatient, setupAdmin } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Setup Admin form (first-run bootstrap)
  const [setupForm, setSetupForm] = useState({
    name: 'Dr. Vikram Rao',
    email: 'superadmin@medicare.local',
    password: '',
    hospitalName: 'MediCare Multi-Specialty Hospital',
    seedDemoData: true,
  });

  // Login form
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });

  // Patient self-register form
  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    dateOfBirth: '1992-05-15',
    gender: 'Male',
    bloodGroup: 'O+',
  });

  // Forgot / Reset password
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [previewCode, setPreviewCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await setupAdmin(setupForm);
      toast.success(`Welcome to MediCare HMS, ${user.name}.`);
      navigate('/dashboard');
    } catch (err) {
      toast.error(getApiError(err, 'Initial setup failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(loginForm.email, loginForm.password);
      toast.success(`Signed in as ${user.name} (${user.role})`);
      navigate(user.role === 'Patient' ? '/portal' : '/dashboard');
    } catch (err) {
      toast.error(getApiError(err, 'Invalid credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await registerPatient(regForm);
      toast.success(`Patient account created for ${user.name}.`);
      navigate('/portal');
    } catch (err) {
      toast.error(getApiError(err, 'Registration failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: resetEmail });
      toast.info(res.data.message);
      if (res.data.previewResetCode) {
        setPreviewCode(res.data.previewResetCode);
        setResetCode(res.data.previewResetCode);
      }
      setMode('reset');
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/auth/reset-password', {
        email: resetEmail,
        resetCode,
        newPassword,
      });
      toast.success(res.data.message);
      setLoginForm({ email: resetEmail, password: '' });
      setPreviewCode('');
      setMode('login');
    } catch (err) {
      toast.error(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F8FAFC]">
      {/* Left Brand Architectural Panel */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 relative overflow-hidden bg-slate-900">
        <img
          src={hospitalHeroImg}
          alt="MediCare Multi-Specialty Hospital Atrium"
          decoding="async"
          fetchPriority="high"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/50 to-slate-900/20" />
        <div className="relative z-10 flex flex-col justify-between p-10 text-white w-full">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB] flex items-center justify-center shadow-sm">
              <HeartPulse className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">MediCare HMS</h1>
              <p className="text-xs text-slate-300">{hospital.hospitalName}</p>
            </div>
          </div>

          <div className="max-w-md space-y-5">
            <h2 className="text-3xl font-bold leading-tight tracking-tight [text-wrap:balance]">
              Unified clinical operations, diagnostics, and hospital finance.
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Centralize OPD consultations, IPD ward allocation, pharmacy stock, NABL laboratory reporting, billing, and patient self-service with role-based access control.
            </p>
            <div className="pt-4 border-t border-white/15 grid grid-cols-3 gap-4 text-xs text-slate-200">
              <div>
                <p className="font-mono font-semibold text-base text-white">9 Roles</p>
                <p className="text-slate-300 mt-0.5">Server RBAC</p>
              </div>
              <div>
                <p className="font-mono font-semibold text-base text-white">22 Models</p>
                <p className="text-slate-300 mt-0.5">MongoDB Atlas</p>
              </div>
              <div>
                <p className="font-mono font-semibold text-base text-white">DPDP</p>
                <p className="text-slate-300 mt-0.5">Audit Logged</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Area */}
      <div className="lg:col-span-7 xl:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          {/* Mobile Brand Header */}
          <div className="flex items-center gap-2.5 mb-8 lg:hidden">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB] flex items-center justify-center text-white">
              <HeartPulse className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold text-slate-900">MediCare HMS</span>
          </div>

          {requiresInitialSetup ? (
            <div className="bg-white border border-slate-200 rounded-xl p-7 shadow-xs">
              <div className="flex items-center gap-2 text-[#0D9488] text-xs font-semibold mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>First-Run System Initialization</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Claim Super Admin Account</h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Set your primary Super Admin credentials to lock system setup. Optionally populate clearly labeled synthetic hospital data for immediate testing across all 9 roles.
              </p>

              <form onSubmit={handleSetupSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Hospital Name</label>
                  <input
                    type="text"
                    required
                    value={setupForm.hospitalName}
                    onChange={(e) => setSetupForm({ ...setupForm, hospitalName: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Super Admin Full Name</label>
                  <input
                    type="text"
                    required
                    value={setupForm.name}
                    onChange={(e) => setSetupForm({ ...setupForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Super Admin Email</label>
                  <input
                    type="email"
                    required
                    value={setupForm.email}
                    onChange={(e) => setSetupForm({ ...setupForm, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Choose Strong Password (min 8 chars)</label>
                  <div className="relative">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder="Enter your admin password"
                      value={setupForm.password}
                      onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })}
                      className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setupForm.seedDemoData}
                    onChange={(e) => setSetupForm({ ...setupForm, seedDemoData: e.target.checked })}
                    className="mt-0.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <span className="text-xs text-slate-600 leading-relaxed">
                    Load synthetic hospital dataset (14 departments, doctors, wards/beds, pharmacy, lab tests, invoices, and 8 role test accounts secured with your chosen password above).
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <span>{submitting ? 'Initializing MediCare HMS...' : 'Initialize Platform & Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-7 shadow-xs">
              {/* Mode Switcher */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Staff & Patient Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Patient Registration
                </button>
              </div>

              {mode === 'login' && (
                <>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sign in to MediCare HMS</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Access your clinical, administrative, or patient portal workspace.
                  </p>

                  <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="name@hospital.org"
                        value={loginForm.email}
                        onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-700">Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            setResetEmail(loginForm.email);
                            setMode('forgot');
                          }}
                          className="text-xs font-medium text-[#2563EB] hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type={showPwd ? 'text' : 'password'}
                          required
                          placeholder="Enter your password"
                          value={loginForm.password}
                          onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                          className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
                    >
                      {submitting ? 'Signing In...' : 'Sign In'}
                    </button>
                  </form>

                  {/* Quick email fill for testing synthetic RBAC accounts */}
                  <div className="mt-6 pt-5 border-t border-slate-200">
                    <p className="text-xs font-medium text-slate-700 mb-2">
                      Synthetic RBAC Role Emails (use your setup password):
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {DEMO_ROLE_ACCOUNTS.map((acc) => (
                        <button
                          key={acc.email}
                          type="button"
                          onClick={() => setLoginForm((f) => ({ ...f, email: acc.email }))}
                          className="text-left px-2.5 py-1.5 rounded-md border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/40 text-xs transition-colors"
                        >
                          <span className="font-medium text-slate-900 block truncate">{acc.role}</span>
                          <span className="text-[11px] text-slate-500 block truncate">{acc.email}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {mode === 'register' && (
                <>
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight">Create Patient Account</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Book appointments, view digital prescriptions, lab reports, and invoices.
                  </p>
                  <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={regForm.name}
                        onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                        <input
                          type="email"
                          required
                          value={regForm.email}
                          onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                        <input
                          type="text"
                          required
                          value={regForm.phone}
                          onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">DOB</label>
                        <input
                          type="date"
                          required
                          value={regForm.dateOfBirth}
                          onChange={(e) => setRegForm({ ...regForm, dateOfBirth: e.target.value })}
                          className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                        <select
                          value={regForm.gender}
                          onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                          className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option>Male</option>
                          <option>Female</option>
                          <option>Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
                        <select
                          value={regForm.bloodGroup}
                          onChange={(e) => setRegForm({ ...regForm, bloodGroup: e.target.value })}
                          className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((bg) => (
                            <option key={bg}>{bg}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Password (min 8 chars)</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={regForm.password}
                        onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 bg-[#0D9488] hover:bg-teal-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60"
                    >
                      {submitting ? 'Creating Account...' : 'Register Patient Account'}
                    </button>
                  </form>
                </>
              )}

              {mode === 'forgot' && (
                <>
                  <h2 className="text-xl font-bold text-slate-900">Reset Password</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Enter your registered email to receive a 15-minute one-time verification code.
                  </p>
                  <form onSubmit={handleForgotSubmit} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Account Email</label>
                      <input
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg"
                    >
                      {submitting ? 'Generating Code...' : 'Send Reset Code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('login')}
                      className="w-full text-xs text-slate-600 hover:text-slate-900"
                    >
                      Back to Sign In
                    </button>
                  </form>
                </>
              )}

              {mode === 'reset' && (
                <>
                  <h2 className="text-xl font-bold text-slate-900">Set New Password</h2>
                  {previewCode && (
                    <div className="mt-3 p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
                      Preview Reset Code: <strong className="font-mono">{previewCode}</strong>
                    </div>
                  )}
                  <form onSubmit={handleResetSubmit} className="mt-4 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Reset Code</label>
                      <input
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">New Password (min 8 chars)</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg"
                    >
                      {submitting ? 'Resetting...' : 'Confirm Password Reset'}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
