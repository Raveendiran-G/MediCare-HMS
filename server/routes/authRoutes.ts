import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Router } from 'express';
import { repo } from '../services/repository.js';
import { USER_ROLES } from '../models/index.js';
import type { UserRole } from '../models/index.js';
import {
  protect,
  signAccessToken,
  signRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
  getJwtSecret,
  type AuthenticatedRequest,
} from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { recordAuditLog } from '../services/auditService.js';
import { ensureHospitalSettings, seedSyntheticHospitalData, hashPassword } from '../services/seedService.js';
import { getDatabaseMode } from '../config/db.js';
import { generateCode, isValidEmail } from '../utils/helpers.js';

const router = Router();

function stripUser(u: any) {
  return {
    _id: String(u._id),
    name: u.name,
    email: u.email,
    role: u.role,
    phone: u.phone || '',
    profileImage: u.profileImage || '',
    isActive: Boolean(u.isActive),
    hospitalId: u.hospitalId || 'HOSP-001',
    createdAt: u.createdAt,
  };
}

// GET /api/auth/setup-status — checks if initial Super Admin setup is needed
router.get('/setup-status', async (_req, res, next) => {
  try {
    const settings = await ensureHospitalSettings();
    const superAdminCount = await repo.count('users', { role: 'Super Admin' });
    const totalUsers = await repo.count('users');
    res.json({
      requiresInitialSetup: superAdminCount === 0,
      totalUsers,
      databaseMode: getDatabaseMode(),
      hospital: {
        hospitalName: settings.hospitalName,
        tagline: settings.tagline,
        logoUrl: settings.logoUrl,
        currencySymbol: settings.currencySymbol,
        taxRate: settings.taxRate,
        taxLabel: settings.taxLabel,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/setup-admin — one-time first-run Super Admin claim + optional synthetic demo dataset
router.post('/setup-admin', async (req, res, next) => {
  try {
    const existingAdmin = await repo.count('users', { role: 'Super Admin' });
    if (existingAdmin > 0) {
      res.status(403).json({ error: 'Initial setup has already been completed. Please sign in.' });
      return;
    }

    const { name, email, password, hospitalName, seedDemoData = true } = req.body;
    if (!name || !email || !password) {
      res.status(400).json({ error: 'Full name, email, and password are required.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (String(password).length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const passwordHash = await hashPassword(String(password));
    const adminUser = await repo.create('users', {
      name: String(name),
      email: String(email).toLowerCase(),
      passwordHash,
      role: 'Super Admin',
      phone: '+91 80 4120 8800',
      profileImage: '',
      isActive: true,
    });

    const settings = await ensureHospitalSettings();
    await repo.updateById('hospital_settings', settings._id, {
      hospitalName: hospitalName ? String(hospitalName) : settings.hospitalName,
      setupCompleted: true,
    });

    if (seedDemoData) {
      await seedSyntheticHospitalData(passwordHash);
    }

    const cleanUser = stripUser(adminUser);
    const accessToken = signAccessToken(cleanUser);
    const refreshToken = signRefreshToken(cleanUser);
    setRefreshCookie(res, refreshToken);

    await recordAuditLog({
      req,
      userId: cleanUser._id,
      userName: cleanUser.name,
      userRole: cleanUser.role,
      action: 'INITIAL_SETUP',
      module: 'Authentication',
      recordId: cleanUser._id,
      details: `Super Admin initialized hospital platform (synthetic demo data: ${Boolean(seedDemoData)})`,
    });

    res.status(201).json({
      message: 'MediCare HMS initialized successfully.',
      accessToken,
      user: cleanUser,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/register — self-registration for Patients
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, phone, dateOfBirth, gender, bloodGroup } = req.body;
    if (!name || !email || !password) {
      res.status(400).json({ error: 'Name, email, and password are required.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Invalid email address.' });
      return;
    }
    if (String(password).length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const normalizedEmail = String(email).toLowerCase();
    const exists = await repo.findOne('users', { email: normalizedEmail });
    if (exists) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await hashPassword(String(password));
    const user = await repo.create('users', {
      name: String(name),
      email: normalizedEmail,
      passwordHash,
      role: 'Patient',
      phone: phone ? String(phone) : '',
      isActive: true,
    });

    // Link a Patient record automatically
    const existingCount = await repo.count('patients');
    const patient = await repo.create('patients', {
      patientId: generateCode('PAT', existingCount + 1),
      userId: user._id,
      fullName: String(name),
      dateOfBirth: dateOfBirth || '1990-01-01',
      gender: ['Male', 'Female', 'Other'].includes(gender) ? gender : 'Other',
      bloodGroup: bloodGroup || 'Unknown',
      phone: phone ? String(phone) : 'Not provided',
      email: normalizedEmail,
      address: '',
      emergencyContact: { name: '', relationship: '', phone: '' },
      allergies: [],
      medicalConditions: [],
      registrationDate: new Date().toISOString(),
      isArchived: false,
    });

    const cleanUser = stripUser(user);
    const accessToken = signAccessToken(cleanUser);
    const refreshToken = signRefreshToken(cleanUser);
    setRefreshCookie(res, refreshToken);

    await recordAuditLog({
      req,
      userId: cleanUser._id,
      userName: cleanUser.name,
      userRole: cleanUser.role,
      action: 'REGISTER_PATIENT',
      module: 'Authentication',
      recordId: patient.patientId,
      details: `Patient self-registered (${patient.patientId})`,
    });

    res.status(201).json({
      accessToken,
      user: { ...cleanUser, patientProfileId: patient._id, patientCode: patient.patientId },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = String(email).toLowerCase();
    const user = await repo.findOne('users', { email: normalizedEmail });
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: 'This account has been deactivated. Contact Hospital Administration.' });
      return;
    }

    const match = await bcrypt.compare(String(password), user.passwordHash);
    if (!match) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const cleanUser = stripUser(user);
    const accessToken = signAccessToken(cleanUser);
    const refreshToken = signRefreshToken(cleanUser);
    setRefreshCookie(res, refreshToken);

    const linkedPatient =
      cleanUser.role === 'Patient' ? await repo.findOne('patients', { userId: cleanUser._id }) : null;
    const linkedDoctor =
      cleanUser.role === 'Doctor' ? await repo.findOne('doctors', { userId: cleanUser._id }) : null;

    await recordAuditLog({
      req,
      userId: cleanUser._id,
      userName: cleanUser.name,
      userRole: cleanUser.role,
      action: 'LOGIN',
      module: 'Authentication',
      recordId: cleanUser._id,
      details: `User signed in as ${cleanUser.role}`,
    });

    res.json({
      accessToken,
      user: {
        ...cleanUser,
        patientProfileId: linkedPatient?._id || null,
        patientCode: linkedPatient?.patientId || null,
        doctorProfileId: linkedDoctor?._id || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/refresh — exchanges HttpOnly cookie for fresh in-memory Bearer token
router.post('/refresh', async (req, res, next) => {
  try {
    // CSRF safeguard on cookie-authenticated POST route
    const xRequestedWith = req.headers['x-requested-with'];
    if (xRequestedWith !== 'XMLHttpRequest') {
      res.status(403).json({ error: 'Invalid session refresh request.' });
      return;
    }

    const cookieToken = req.cookies?.hms_refresh;
    if (!cookieToken) {
      res.status(401).json({ error: 'No active session.' });
      return;
    }

    const decoded = jwt.verify(cookieToken, getJwtSecret()) as { sub?: string; type?: string };
    if (!decoded.sub || decoded.type !== 'refresh') {
      clearRefreshCookie(res);
      res.status(401).json({ error: 'Session expired.' });
      return;
    }

    const user = await repo.findById('users', decoded.sub);
    if (!user || !user.isActive) {
      clearRefreshCookie(res);
      res.status(401).json({ error: 'Account unavailable.' });
      return;
    }

    const cleanUser = stripUser(user);
    const accessToken = signAccessToken(cleanUser);
    const linkedPatient =
      cleanUser.role === 'Patient' ? await repo.findOne('patients', { userId: cleanUser._id }) : null;
    const linkedDoctor =
      cleanUser.role === 'Doctor' ? await repo.findOne('doctors', { userId: cleanUser._id }) : null;

    res.json({
      accessToken,
      user: {
        ...cleanUser,
        patientProfileId: linkedPatient?._id || null,
        patientCode: linkedPatient?.patientId || null,
        doctorProfileId: linkedDoctor?._id || null,
      },
    });
  } catch {
    clearRefreshCookie(res);
    res.status(401).json({ error: 'Session expired.' });
  }
});

// POST /api/auth/logout
router.post('/logout', async (req: AuthenticatedRequest, res) => {
  clearRefreshCookie(res);
  res.json({ message: 'Signed out successfully.' });
});

// GET /api/auth/me
router.get('/me', protect, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;
    const linkedPatient =
      user.role === 'Patient' ? await repo.findOne('patients', { userId: user._id }) : null;
    const linkedDoctor =
      user.role === 'Doctor' ? await repo.findOne('doctors', { userId: user._id }) : null;
    res.json({
      user: {
        ...user,
        patientProfileId: linkedPatient?._id || null,
        patientCode: linkedPatient?.patientId || null,
        doctorProfileId: linkedDoctor?._id || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/auth/profile
router.put('/profile', protect, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { name, phone, profileImage } = req.body;
    const updates: Record<string, any> = {};
    if (name && String(name).trim().length >= 2) updates.name = String(name).trim();
    if (phone !== undefined) updates.phone = String(phone).trim();
    if (profileImage !== undefined) updates.profileImage = String(profileImage).trim();

    const updated = await repo.updateById('users', req.user!._id, updates);
    await recordAuditLog({
      req,
      action: 'UPDATE_PROFILE',
      module: 'Authentication',
      recordId: req.user!._id,
      details: 'Updated personal profile details',
    });
    res.json({ user: stripUser(updated) });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/change-password
router.post('/change-password', protect, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current and new passwords are required.' });
      return;
    }
    if (String(newPassword).length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    const user = await repo.findById('users', req.user!._id);
    const valid = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!valid) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    const passwordHash = await hashPassword(String(newPassword));
    await repo.updateById('users', user._id, { passwordHash });
    await recordAuditLog({
      req,
      action: 'CHANGE_PASSWORD',
      module: 'Authentication',
      recordId: user._id,
      details: 'Password updated by authenticated user',
    });

    res.json({ message: 'Password changed successfully.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email || !isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const user = await repo.findOne('users', { email: String(email).toLowerCase() });
    if (!user) {
      res.json({
        message: 'If an account matches that email, a password reset code has been generated.',
      });
      return;
    }

    const rawToken = crypto.randomBytes(16).toString('hex').toUpperCase().slice(0, 12);
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiry = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await repo.updateById('users', user._id, {
      resetTokenHash: tokenHash,
      resetTokenExpiry: expiry,
    });

    await recordAuditLog({
      req,
      userId: user._id,
      userName: user.name,
      userRole: user.role,
      action: 'FORGOT_PASSWORD_REQUEST',
      module: 'Authentication',
      recordId: user._id,
      details: 'Password reset token generated (15-min expiry)',
    });

    res.json({
      message:
        'Password reset code generated (valid for 15 minutes). In environments without an external SMTP server configured, use the one-time code below to test password reset.',
      previewResetCode: process.env.NODE_ENV !== 'production' ? rawToken : undefined,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res, next) => {
  try {
    const { email, resetCode, newPassword } = req.body;
    if (!email || !resetCode || !newPassword) {
      res.status(400).json({ error: 'Email, reset code, and new password are required.' });
      return;
    }
    if (String(newPassword).length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    const user = await repo.findOne('users', { email: String(email).toLowerCase() });
    if (!user || !user.resetTokenHash || !user.resetTokenExpiry) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }
    if (new Date(user.resetTokenExpiry).getTime() < Date.now()) {
      res.status(400).json({ error: 'Reset code has expired. Request a new one.' });
      return;
    }

    const submittedHash = crypto
      .createHash('sha256')
      .update(String(resetCode).trim().toUpperCase())
      .digest('hex');
    if (submittedHash !== user.resetTokenHash) {
      res.status(400).json({ error: 'Invalid reset code.' });
      return;
    }

    const passwordHash = await hashPassword(String(newPassword));
    await repo.updateById('users', user._id, {
      passwordHash,
      resetTokenHash: null,
      resetTokenExpiry: null,
    });

    await recordAuditLog({
      req,
      userId: user._id,
      userName: user.name,
      userRole: user.role,
      action: 'RESET_PASSWORD',
      module: 'Authentication',
      recordId: user._id,
      details: 'Password successfully reset using verified token',
    });

    res.json({ message: 'Password reset successful. You may now sign in with your new password.' });
  } catch (err) {
    next(err);
  }
});

// Admin User Management Routes
router.get('/users', protect, authorize('Super Admin', 'Hospital Admin'), async (req, res, next) => {
  try {
    const { role, search } = req.query;
    const filter: Record<string, any> = {};
    if (role && role !== 'All') filter.role = String(role);
    const all = await repo.find('users', filter, { sort: { createdAt: -1 } });
    const filtered = search
      ? all.filter(
          (u) =>
            u.name.toLowerCase().includes(String(search).toLowerCase()) ||
            u.email.toLowerCase().includes(String(search).toLowerCase())
        )
      : all;
    res.json({ users: filtered.map(stripUser) });
  } catch (err) {
    next(err);
  }
});

router.post('/users', protect, authorize('Super Admin', 'Hospital Admin'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { name, email, password, role, phone } = req.body;
    if (!name || !email || !password || !role) {
      res.status(400).json({ error: 'Name, email, password, and role are required.' });
      return;
    }
    if (!USER_ROLES.includes(role as UserRole)) {
      res.status(400).json({ error: 'Invalid user role specified.' });
      return;
    }
    if (role === 'Super Admin' && req.user!.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can create another Super Admin.' });
      return;
    }
    if (String(password).length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const exists = await repo.findOne('users', { email: String(email).toLowerCase() });
    if (exists) {
      res.status(409).json({ error: 'Email already registered.' });
      return;
    }

    const passwordHash = await hashPassword(String(password));
    const created = await repo.create('users', {
      name: String(name),
      email: String(email).toLowerCase(),
      passwordHash,
      role,
      phone: phone ? String(phone) : '',
      isActive: true,
    });

    await recordAuditLog({
      req,
      action: 'CREATE_USER',
      module: 'User Management',
      recordId: created._id,
      details: `Created user ${created.email} with role ${created.role}`,
    });

    res.status(201).json({ user: stripUser(created) });
  } catch (err) {
    next(err);
  }
});

router.put('/users/:id', protect, authorize('Super Admin', 'Hospital Admin'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const target = await repo.findById('users', String(req.params.id));
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'Super Admin' && req.user!.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only Super Admin can modify a Super Admin account.' });
      return;
    }

    const { name, role, phone, isActive } = req.body;
    const updates: Record<string, any> = {};
    if (name) updates.name = String(name);
    if (phone !== undefined) updates.phone = String(phone);
    if (typeof isActive === 'boolean') updates.isActive = isActive;
    if (role && USER_ROLES.includes(role as UserRole)) {
      if (role === 'Super Admin' && req.user!.role !== 'Super Admin') {
        res.status(403).json({ error: 'Only Super Admin can assign Super Admin role.' });
        return;
      }
      updates.role = role;
    }

    const updated = await repo.updateById('users', String(req.params.id), updates);
    await recordAuditLog({
      req,
      action: 'UPDATE_USER',
      module: 'User Management',
      recordId: String(req.params.id),
      details: `Updated user ${target.email}`,
    });
    res.json({ user: stripUser(updated) });
  } catch (err) {
    next(err);
  }
});

export default router;
