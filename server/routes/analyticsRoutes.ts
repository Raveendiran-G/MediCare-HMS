import { Router } from 'express';
import { repo } from '../services/repository.js';
import { protect, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { askHospitalAdminAssistant } from '../services/geminiService.js';
import { ensureHospitalSettings } from '../services/seedService.js';
import { recordAuditLog } from '../services/auditService.js';
import { getDatabaseMode, getDatabaseNotice } from '../config/db.js';

const router = Router();

const STAFF_ROLES = [
  'Super Admin',
  'Hospital Admin',
  'Doctor',
  'Receptionist',
  'Nurse',
  'Pharmacist',
  'Laboratory Technician',
  'Accountant',
] as const;

// Short-lived in-memory cache for dashboard overview to avoid hammering Atlas on rapid navigations
let dashboardCachePayload: { data: any; expiresAt: number } | null = null;
const DASHBOARD_CACHE_TTL_MS = 10_000;

// ==========================================
// DASHBOARD DYNAMIC ENDPOINTS (/api/dashboard/*)
// ==========================================
router.get('/dashboard/stats', protect, authorize(...STAFF_ROLES), async (req: AuthenticatedRequest, res, next) => {
  try {
    const forceFresh = req.query.fresh === '1' || req.query.fresh === 'true';
    if (!forceFresh && dashboardCachePayload && Date.now() < dashboardCachePayload.expiresAt) {
      res.setHeader('Cache-Control', 'private, max-age=5');
      res.json(dashboardCachePayload.data);
      return;
    }

    const [patients, doctors, staff, appointments, admissions, beds, wards, departments, invoices, payments, labTests, medicines, batches, auditLogs] =
      await Promise.all([
        repo.find(
          'patients',
          { isArchived: false },
          { sort: { registrationDate: -1 }, projection: '_id patientId fullName gender bloodGroup registrationDate createdAt' }
        ),
        repo.find('doctors', {}, { projection: '_id fullName status departmentId' }),
        repo.find('staff', {}, { projection: '_id employmentStatus' }),
        repo.find(
          'appointments',
          {},
          { sort: { appointmentDate: 1, startTime: 1 }, projection: '_id appointmentId patientId doctorId departmentId appointmentDate startTime status isEmergency' }
        ),
        repo.find('admissions', {}, { projection: '_id admissionStatus isEmergency' }),
        repo.find('beds', {}, { projection: '_id wardId bedStatus' }),
        repo.find('wards', {}, { projection: '_id wardName' }),
        repo.find('departments', {}, { projection: '_id departmentName' }),
        repo.find('invoices', {}, { sort: { invoiceDate: -1 }, projection: '_id invoiceDate totalAmount balanceAmount items.category items.amount' }),
        repo.find('payments', {}, { sort: { paymentDate: -1 }, projection: '_id paymentId patientId amount paymentMethod paymentStatus paymentDate' }),
        repo.find(
          'laboratory_tests',
          {},
          { sort: { orderedDate: -1 }, projection: '_id testId patientId doctorId testName testCategory testStatus orderedDate' }
        ),
        repo.find('medicines', {}, { projection: '_id medicineId medicineName category minimumStock' }),
        repo.find('medicine_batches', {}, { projection: '_id medicineId quantity' }),
        repo.find('audit_logs', {}, { sort: { timestamp: -1 }, limit: 12 }),
      ]);

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const patMap = Object.fromEntries(patients.map((p) => [p._id, p]));
    const docMap = Object.fromEntries(doctors.map((d) => [d._id, d]));
    const deptMap = Object.fromEntries(departments.map((d) => [d._id, d]));

    const todaysAppointments = appointments.filter((a) => a.appointmentDate === todayStr);
    const activeAdmissions = admissions.filter((a) => a.admissionStatus === 'Admitted');
    const availableBeds = beds.filter((b) => b.bedStatus === 'Available');
    const todaysRevenue = payments
      .filter((p) => p.paymentStatus !== 'Refunded' && String(p.paymentDate).slice(0, 10) === todayStr)
      .reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const pendingPaymentsTotal = invoices.reduce((s, i) => s + (Number(i.balanceAmount) || 0), 0);
    const emergencyCases =
      activeAdmissions.filter((a) => a.isEmergency).length +
      todaysAppointments.filter((a) => a.isEmergency).length;

    // Low medicine stock alerts
    const lowStockAlerts = medicines
      .map((m) => {
        const qty = batches
          .filter((b) => String(b.medicineId) === String(m._id))
          .reduce((s, b) => s + (Number(b.quantity) || 0), 0);
        return { _id: m._id, medicineId: m.medicineId, medicineName: m.medicineName, category: m.category, quantity: qty, minimumStock: m.minimumStock };
      })
      .filter((m) => m.quantity <= Number(m.minimumStock))
      .sort((a, b) => a.quantity - b.quantity)
      .slice(0, 6);

    // Pending laboratory reports
    const pendingLabReports = labTests
      .filter((t) => t.testStatus !== 'Approved')
      .slice(0, 6)
      .map((t) => ({
        ...t,
        patientName: patMap[t.patientId]?.fullName || 'Patient',
        doctorName: docMap[t.doctorId]?.fullName || 'Doctor',
      }));

    // Department-wise patient statistics
    const deptStats = departments
      .map((d) => {
        const deptAppts = appointments.filter((a) => String(a.departmentId) === String(d._id));
        return {
          department: d.departmentName,
          appointments: deptAppts.length,
          patients: new Set(deptAppts.map((a) => String(a.patientId))).size,
        };
      })
      .filter((d) => d.appointments > 0 || d.patients > 0)
      .sort((a, b) => b.appointments - a.appointments)
      .slice(0, 8);

    // Bed occupancy by ward
    const bedOccupancyByWard = wards.map((w) => {
      const wBeds = beds.filter((b) => String(b.wardId) === String(w._id));
      return {
        ward: w.wardName.split(' ').slice(0, 2).join(' '),
        occupied: wBeds.filter((b) => b.bedStatus === 'Occupied').length,
        available: wBeds.filter((b) => b.bedStatus === 'Available').length,
        maintenance: wBeds.filter((b) => b.bedStatus === 'Maintenance').length,
      };
    });

    // Embedded Revenue Analytics (eliminates separate /dashboard/revenue round-trip)
    const revenueDaily: { date: string; collected: number; billed: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
      const collected = payments
        .filter((p) => p.paymentStatus !== 'Refunded' && String(p.paymentDate).slice(0, 10) === d)
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const billed = invoices
        .filter((inv) => String(inv.invoiceDate).slice(0, 10) === d)
        .reduce((s, inv) => s + (Number(inv.totalAmount) || 0), 0);
      revenueDaily.push({ date: d.slice(5), collected, billed });
    }
    const byCategoryMap: Record<string, number> = {};
    for (const inv of invoices) {
      for (const item of inv.items || []) {
        byCategoryMap[item.category] = (byCategoryMap[item.category] || 0) + (Number(item.amount) || 0);
      }
    }
    const revenueByCategory = Object.entries(byCategoryMap).map(([category, amount]) => ({ category, amount }));

    // Embedded Patient Registrations Chart (eliminates separate /dashboard/patients round-trip)
    const patientDaily: { date: string; registrations: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
      const count = patients.filter((p) => String(p.registrationDate || p.createdAt).slice(0, 10) === d).length;
      patientDaily.push({ date: d.slice(5), registrations: count });
    }
    const monthlyMap: Record<string, number> = {};
    for (const p of patients) {
      const ym = String(p.registrationDate || p.createdAt).slice(0, 7);
      monthlyMap[ym] = (monthlyMap[ym] || 0) + 1;
    }
    const patientMonthly = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, registrations]) => ({ month, registrations }));

    // Embedded Appointment Status Breakdown (eliminates separate /dashboard/appointments round-trip)
    const byStatusMap: Record<string, number> = {};
    for (const a of appointments) {
      byStatusMap[a.status] = (byStatusMap[a.status] || 0) + 1;
    }
    const appointmentByStatus = Object.entries(byStatusMap).map(([status, count]) => ({ status, count }));

    const payload = {
      databaseMode: getDatabaseMode(),
      kpis: {
        totalPatients: patients.length,
        totalDoctors: doctors.filter((d) => d.status === 'Active').length,
        totalStaff: staff.filter((s) => s.employmentStatus === 'Active').length,
        todaysAppointments: todaysAppointments.length,
        admittedPatients: activeAdmissions.length,
        availableBeds: availableBeds.length,
        totalBeds: beds.length,
        todaysRevenue,
        pendingPayments: pendingPaymentsTotal,
        emergencyCases,
      },
      recentPatients: patients.slice(0, 5),
      upcomingAppointments: appointments
        .filter((a) => a.appointmentDate >= todayStr && !['Cancelled', 'Completed', 'No Show'].includes(a.status))
        .slice(0, 6)
        .map((a) => ({
          ...a,
          patientName: patMap[a.patientId]?.fullName || 'Patient',
          doctorName: docMap[a.doctorId]?.fullName || 'Doctor',
          departmentName: deptMap[a.departmentId]?.departmentName || 'General',
        })),
      recentActivities: auditLogs,
      recentPayments: payments.slice(0, 5).map((p) => ({
        ...p,
        patientName: patMap[p.patientId]?.fullName || 'Patient',
      })),
      pendingLabReports,
      lowStockAlerts,
      deptStats,
      bedOccupancyByWard,
      revenue: { daily: revenueDaily, byCategory: revenueByCategory },
      patientCharts: { daily: patientDaily, monthly: patientMonthly },
      appointmentCharts: { byStatus: appointmentByStatus, total: appointments.length },
    };

    dashboardCachePayload = { data: payload, expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS };
    res.setHeader('Cache-Control', 'private, max-age=5');
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get('/dashboard/revenue', protect, authorize(...STAFF_ROLES), async (_req, res, next) => {
  try {
    const [payments, invoices] = await Promise.all([repo.find('payments'), repo.find('invoices')]);
    const days: { date: string; collected: number; billed: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
      const collected = payments
        .filter((p) => p.paymentStatus !== 'Refunded' && String(p.paymentDate).slice(0, 10) === d)
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const billed = invoices
        .filter((inv) => String(inv.invoiceDate).slice(0, 10) === d)
        .reduce((s, inv) => s + (Number(inv.totalAmount) || 0), 0);
      days.push({ date: d.slice(5), collected, billed });
    }

    const byCategoryMap: Record<string, number> = {};
    for (const inv of invoices) {
      for (const item of inv.items || []) {
        byCategoryMap[item.category] = (byCategoryMap[item.category] || 0) + (Number(item.amount) || 0);
      }
    }
    const byCategory = Object.entries(byCategoryMap).map(([category, amount]) => ({ category, amount }));

    res.json({ daily: days, byCategory });
  } catch (err) {
    next(err);
  }
});

router.get('/dashboard/patients', protect, authorize(...STAFF_ROLES), async (_req, res, next) => {
  try {
    const patients = await repo.find('patients', { isArchived: false });
    const now = new Date();
    const daily: { date: string; registrations: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
      const count = patients.filter((p) => String(p.registrationDate || p.createdAt).slice(0, 10) === d).length;
      daily.push({ date: d.slice(5), registrations: count });
    }

    const monthlyMap: Record<string, number> = {};
    for (const p of patients) {
      const ym = String(p.registrationDate || p.createdAt).slice(0, 7);
      monthlyMap[ym] = (monthlyMap[ym] || 0) + 1;
    }
    const monthly = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, registrations]) => ({ month, registrations }));

    res.json({ daily, monthly });
  } catch (err) {
    next(err);
  }
});

router.get('/dashboard/appointments', protect, authorize(...STAFF_ROLES), async (_req, res, next) => {
  try {
    const appointments = await repo.find('appointments');
    const byStatusMap: Record<string, number> = {};
    for (const a of appointments) {
      byStatusMap[a.status] = (byStatusMap[a.status] || 0) + 1;
    }
    const byStatus = Object.entries(byStatusMap).map(([status, count]) => ({ status, count }));
    res.json({ byStatus, total: appointments.length });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// REPORTS ENDPOINTS (/api/reports/*)
// ==========================================
router.get('/reports/patients', protect, authorize(...STAFF_ROLES), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const patients = await repo.find('patients', { isArchived: false }, { sort: { registrationDate: -1 } });
    const filtered = patients.filter((p) => {
      const d = String(p.registrationDate || p.createdAt).slice(0, 10);
      if (from && d < String(from)) return false;
      if (to && d > String(to)) return false;
      return true;
    });
    res.json({ data: filtered, total: filtered.length });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/revenue', protect, authorize('Super Admin', 'Hospital Admin', 'Accountant'), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const [invoices, payments, patients] = await Promise.all([
      repo.find('invoices', {}, { sort: { invoiceDate: -1 } }),
      repo.find('payments', {}, { sort: { paymentDate: -1 } }),
      repo.find('patients'),
    ]);
    const patMap = Object.fromEntries(patients.map((p) => [p._id, p.fullName]));

    const filteredInvoices = invoices
      .filter((i) => {
        const d = String(i.invoiceDate).slice(0, 10);
        if (from && d < String(from)) return false;
        if (to && d > String(to)) return false;
        return true;
      })
      .map((i) => ({ ...i, patientName: patMap[i.patientId] || 'Patient' }));

    const filteredPayments = payments
      .filter((p) => {
        const d = String(p.paymentDate).slice(0, 10);
        if (from && d < String(from)) return false;
        if (to && d > String(to)) return false;
        return true;
      })
      .map((p) => ({ ...p, patientName: patMap[p.patientId] || 'Patient' }));

    res.json({
      invoices: filteredInvoices,
      payments: filteredPayments,
      summary: {
        totalBilled: filteredInvoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0),
        totalCollected: filteredPayments
          .filter((p) => p.paymentStatus !== 'Refunded')
          .reduce((s, p) => s + Number(p.amount || 0), 0),
        totalPending: filteredInvoices.reduce((s, i) => s + Number(i.balanceAmount || 0), 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/appointments', protect, authorize(...STAFF_ROLES), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const [appointments, doctors, departments, patients] = await Promise.all([
      repo.find('appointments'),
      repo.find('doctors'),
      repo.find('departments'),
      repo.find('patients'),
    ]);
    const docMap = Object.fromEntries(doctors.map((d) => [d._id, d.fullName]));
    const deptMap = Object.fromEntries(departments.map((d) => [d._id, d.departmentName]));
    const patMap = Object.fromEntries(patients.map((p) => [p._id, p.fullName]));

    const filtered = appointments
      .filter((a) => {
        if (from && a.appointmentDate < String(from)) return false;
        if (to && a.appointmentDate > String(to)) return false;
        return true;
      })
      .map((a) => ({
        ...a,
        doctorName: docMap[a.doctorId] || 'Doctor',
        departmentName: deptMap[a.departmentId] || 'General',
        patientName: patMap[a.patientId] || 'Patient',
      }));

    // Doctor performance aggregation
    const doctorPerformance = doctors.map((d) => {
      const docAppts = filtered.filter((a) => String(a.doctorId) === String(d._id));
      return {
        doctorId: d.doctorId,
        doctorName: d.fullName,
        specialization: d.specialization,
        totalAppointments: docAppts.length,
        completed: docAppts.filter((a) => a.status === 'Completed').length,
        cancelled: docAppts.filter((a) => a.status === 'Cancelled').length,
        estimatedConsultRevenue: docAppts.filter((a) => a.status !== 'Cancelled').length * Number(d.consultationFee || 0),
      };
    });

    res.json({ data: filtered, doctorPerformance });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/pharmacy', protect, authorize('Super Admin', 'Hospital Admin', 'Pharmacist', 'Accountant', 'Doctor'), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const [medicines, batches, sales, patients] = await Promise.all([
      repo.find('medicines'),
      repo.find('medicine_batches'),
      repo.find('pharmacy_sales', {}, { sort: { saleDate: -1 } }),
      repo.find('patients'),
    ]);
    const medMap = Object.fromEntries(medicines.map((m) => [m._id, m]));
    const patMap = Object.fromEntries(patients.map((p) => [p._id, p.fullName]));

    const filteredSales = sales
      .filter((s) => {
        const d = String(s.saleDate).slice(0, 10);
        if (from && d < String(from)) return false;
        if (to && d > String(to)) return false;
        return true;
      })
      .map((s) => ({ ...s, patientName: patMap[s.patientId] || 'Patient' }));

    const stockReport = medicines.map((m) => {
      const mb = batches.filter((b) => String(b.medicineId) === String(m._id));
      const qty = mb.reduce((acc, b) => acc + Number(b.quantity || 0), 0);
      return { ...m, totalQuantity: qty, batchCount: mb.length };
    });

    const expiryReport = batches
      .filter((b) => Number(b.quantity) > 0)
      .map((b) => ({
        ...b,
        medicineName: medMap[b.medicineId]?.medicineName || 'Medicine',
        daysToExpiry: Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / 86400000),
      }))
      .sort((a, b) => a.daysToExpiry - b.daysToExpiry);

    res.json({ sales: filteredSales, stockReport, expiryReport });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/comprehensive', protect, authorize(...STAFF_ROLES), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const [admissions, beds, wards, labTests, patients, doctors] = await Promise.all([
      repo.find('admissions', {}, { sort: { admissionDate: -1 } }),
      repo.find('beds'),
      repo.find('wards'),
      repo.find('laboratory_tests', {}, { sort: { orderedDate: -1 } }),
      repo.find('patients'),
      repo.find('doctors'),
    ]);
    const patMap = Object.fromEntries(patients.map((p) => [p._id, p.fullName]));
    const docMap = Object.fromEntries(doctors.map((d) => [d._id, d.fullName]));
    const wardMap = Object.fromEntries(wards.map((w) => [w._id, w.wardName]));

    const filteredAdmissions = admissions
      .filter((a) => {
        const d = String(a.admissionDate).slice(0, 10);
        if (from && d < String(from)) return false;
        if (to && d > String(to)) return false;
        return true;
      })
      .map((a) => ({
        ...a,
        patientName: patMap[a.patientId] || 'Patient',
        doctorName: docMap[a.doctorId] || 'Doctor',
        wardName: wardMap[a.wardId] || 'Ward',
      }));

    const filteredLab = labTests
      .filter((t) => {
        const d = String(t.orderedDate).slice(0, 10);
        if (from && d < String(from)) return false;
        if (to && d > String(to)) return false;
        return true;
      })
      .map((t) => ({
        ...t,
        patientName: patMap[t.patientId] || 'Patient',
        doctorName: docMap[t.doctorId] || 'Doctor',
      }));

    const bedOccupancy = wards.map((w) => {
      const wb = beds.filter((b) => String(b.wardId) === String(w._id));
      const occ = wb.filter((b) => b.bedStatus === 'Occupied').length;
      return {
        wardName: w.wardName,
        wardType: w.wardType,
        totalBeds: wb.length,
        occupied: occ,
        available: wb.filter((b) => b.bedStatus === 'Available').length,
        occupancyRate: wb.length ? Math.round((occ / wb.length) * 100) : 0,
      };
    });

    res.json({
      admissions: filteredAdmissions,
      discharges: filteredAdmissions.filter((a) => a.admissionStatus === 'Discharged'),
      laboratory: filteredLab,
      bedOccupancy,
    });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// NOTIFICATIONS (/api/notifications)
// ==========================================
router.get('/notifications', protect, async (req: AuthenticatedRequest, res, next) => {
  try {
    const all = await repo.find('notifications', {}, { sort: { createdAt: -1 }, limit: 60 });
    const visible = all.filter((n) => {
      if (n.userId && String(n.userId) === String(req.user!._id)) return true;
      if (req.user!.role === 'Patient') return false;
      return Array.isArray(n.targetRoles) && n.targetRoles.includes(req.user!.role);
    });
    res.json({
      data: visible,
      unreadCount: visible.filter((n) => !n.isRead).length,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/notifications/read-all', protect, async (req: AuthenticatedRequest, res, next) => {
  try {
    const all = await repo.find('notifications', { isRead: false });
    for (const n of all) {
      const matches =
        (n.userId && String(n.userId) === String(req.user!._id)) ||
        (req.user!.role !== 'Patient' && Array.isArray(n.targetRoles) && n.targetRoles.includes(req.user!.role));
      if (matches) {
        await repo.updateById('notifications', n._id, { isRead: true });
      }
    }
    res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
});

router.put('/notifications/:id/read', protect, async (req: AuthenticatedRequest, res, next) => {
  try {
    const notif = await repo.findById('notifications', String(req.params.id));
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    const allowed =
      (notif.userId && String(notif.userId) === String(req.user!._id)) ||
      (req.user!.role !== 'Patient' && Array.isArray(notif.targetRoles) && notif.targetRoles.includes(req.user!.role));
    if (!allowed) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const updated = await repo.updateById('notifications', notif._id, { isRead: true });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// GLOBAL SEARCH (/api/search)
// ==========================================
router.get('/search', protect, async (req: AuthenticatedRequest, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }

    const results: { type: string; id: string; title: string; subtitle: string; path: string }[] = [];

    if (req.user!.role !== 'Patient') {
      const [patients, doctors, medicines, invoices] = await Promise.all([
        repo.find('patients', { isArchived: false }),
        repo.find('doctors'),
        repo.find('medicines'),
        repo.find('invoices'),
      ]);

      for (const p of patients) {
        if (p.fullName.toLowerCase().includes(q) || p.patientId.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q)) {
          results.push({ type: 'Patient', id: p._id, title: p.fullName, subtitle: `${p.patientId} · ${p.phone}`, path: `/patients/${p._id}` });
        }
      }
      for (const d of doctors) {
        if (d.fullName.toLowerCase().includes(q) || d.specialization.toLowerCase().includes(q)) {
          results.push({ type: 'Doctor', id: d._id, title: d.fullName, subtitle: `${d.doctorId} · ${d.specialization}`, path: '/doctors' });
        }
      }
      for (const m of medicines) {
        if (m.medicineName.toLowerCase().includes(q) || m.genericName.toLowerCase().includes(q)) {
          results.push({ type: 'Medicine', id: m._id, title: m.medicineName, subtitle: `${m.medicineId} · ${m.category}`, path: '/pharmacy' });
        }
      }
      if (['Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist'].includes(req.user!.role)) {
        for (const i of invoices) {
          if (i.invoiceId.toLowerCase().includes(q)) {
            results.push({ type: 'Invoice', id: i._id, title: i.invoiceId, subtitle: `₹${i.totalAmount} · ${i.paymentStatus}`, path: '/billing' });
          }
        }
      }
    }

    res.json({ results: results.slice(0, 12) });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// SETTINGS & AUDIT LOGS
// ==========================================
router.get('/settings', protect, async (_req, res, next) => {
  try {
    const settings = await ensureHospitalSettings();
    res.json({ data: settings, databaseMode: getDatabaseMode(), databaseNotice: getDatabaseNotice() });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', protect, authorize('Super Admin', 'Hospital Admin'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const settings = await ensureHospitalSettings();
    const allowed = ['hospitalName', 'tagline', 'address', 'phone', 'email', 'logoUrl', 'taxRate', 'taxLabel', 'currencySymbol'];
    const updates: Record<string, any> = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }
    const updated = await repo.updateById('hospital_settings', settings._id, updates);
    await recordAuditLog({
      req,
      action: 'UPDATE_HOSPITAL_SETTINGS',
      module: 'Settings',
      recordId: settings.hospitalId,
      details: `Updated hospital settings (Tax: ${updated.taxRate}%)`,
    });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', protect, authorize('Super Admin', 'Hospital Admin'), async (req, res, next) => {
  try {
    const logs = await repo.find('audit_logs', {}, { sort: { timestamp: -1 }, limit: 100 });
    res.json({ data: logs });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// GEMINI AI ADMINISTRATIVE ASSISTANT (/api/ai/assistant)
// ==========================================
router.post(
  '/ai/assistant',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Pharmacist', 'Accountant'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { question, history } = req.body;
      if (!question || String(question).trim().length < 2) {
        res.status(400).json({ error: 'Please enter a question for the administrative assistant.' });
        return;
      }

      const { answer, model } = await askHospitalAdminAssistant(
        String(question).trim(),
        Array.isArray(history) ? history : []
      );
      await recordAuditLog({
        req,
        action: 'AI_ASSISTANT_QUERY',
        module: 'AI Assistant',
        recordId: model,
        details: `Administrative analytics query (${String(question).slice(0, 80)})`,
      });

      res.json({ answer, model });
    } catch (err: any) {
      const status = Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500;
      res.status(status).json({
        error: err?.message || 'Unable to process AI administrative query. Check GEMINI_API_KEY in Settings > Secrets.',
      });
    }
  }
);

export default router;
