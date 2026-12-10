import { Router } from 'express';
import { repo } from '../services/repository.ts';
import { protect, type AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { authorize } from '../middleware/roleMiddleware.ts';
import { recordAuditLog, createNotification } from '../services/auditService.ts';
import { calculateAge, generateCode, parsePagination, timesOverlap } from '../utils/helpers.ts';
import { APPOINTMENT_STATUSES } from '../models/index.ts';

const router = Router();

// Helper to resolve patient ownership for Patient role
async function getPatientForUser(userId: string) {
  return repo.findOne('patients', { userId });
}

// ==========================================
// PATIENTS ROUTES (/api/patients)
// ==========================================
router.get(
  '/patients',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse', 'Pharmacist', 'Laboratory Technician', 'Accountant', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { page, limit, skip } = parsePagination(req.query as any);
      const { search, gender, bloodGroup, includeArchived } = req.query;

      if (req.user!.role === 'Patient') {
        const self = await getPatientForUser(req.user!._id);
        const list = self ? [{ ...self, age: calculateAge(self.dateOfBirth) }] : [];
        res.json({ data: list, total: list.length, page: 1, totalPages: 1 });
        return;
      }

      const filter: Record<string, any> = {};
      if (includeArchived !== 'true') filter.isArchived = false;
      if (gender && gender !== 'All') filter.gender = String(gender);
      if (bloodGroup && bloodGroup !== 'All') filter.bloodGroup = String(bloodGroup);

      const all = await repo.find('patients', filter, { sort: { createdAt: -1 } });
      const q = search ? String(search).toLowerCase() : '';
      const filtered = q
        ? all.filter(
            (p) =>
              p.fullName?.toLowerCase().includes(q) ||
              p.patientId?.toLowerCase().includes(q) ||
              p.phone?.toLowerCase().includes(q) ||
              p.email?.toLowerCase().includes(q)
          )
        : all;

      const total = filtered.length;
      const paged = filtered.slice(skip, skip + limit).map((p) => ({
        ...p,
        age: calculateAge(p.dateOfBirth),
      }));

      res.json({ data: paged, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/patients',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const {
        fullName,
        dateOfBirth,
        gender,
        bloodGroup,
        phone,
        email,
        address,
        emergencyContact,
        allergies,
        medicalConditions,
        profileImage,
      } = req.body;

      if (!fullName || !dateOfBirth || !gender || !phone) {
        res.status(400).json({ error: 'Full name, date of birth, gender, and phone are required.' });
        return;
      }

      const count = await repo.count('patients');
      let patientId = generateCode('PAT', count + 1);
      while (await repo.findOne('patients', { patientId })) {
        patientId = generateCode('PAT');
      }

      const created = await repo.create('patients', {
        patientId,
        userId: null,
        fullName: String(fullName),
        dateOfBirth: String(dateOfBirth),
        gender,
        bloodGroup: bloodGroup || 'Unknown',
        phone: String(phone),
        email: email ? String(email).toLowerCase() : '',
        address: address ? String(address) : '',
        emergencyContact: {
          name: emergencyContact?.name || '',
          relationship: emergencyContact?.relationship || '',
          phone: emergencyContact?.phone || '',
        },
        allergies: Array.isArray(allergies)
          ? allergies.filter(Boolean)
          : typeof allergies === 'string' && allergies
          ? allergies.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        medicalConditions: Array.isArray(medicalConditions)
          ? medicalConditions.filter(Boolean)
          : typeof medicalConditions === 'string' && medicalConditions
          ? medicalConditions.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        profileImage: profileImage || '',
        registrationDate: new Date().toISOString(),
        isArchived: false,
      });

      await recordAuditLog({
        req,
        action: 'CREATE_PATIENT',
        module: 'Patients',
        recordId: created.patientId,
        details: `Registered new patient ${created.fullName} (${created.patientId})`,
      });

      res.status(201).json({ data: { ...created, age: calculateAge(created.dateOfBirth) } });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/patients/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse', 'Pharmacist', 'Laboratory Technician', 'Accountant', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const patient = await repo.findById('patients', String(req.params.id));
      if (!patient) {
        res.status(404).json({ error: 'Patient record not found.' });
        return;
      }
      if (req.user!.role === 'Patient' && String(patient.userId) !== String(req.user!._id)) {
        res.status(403).json({ error: 'Patients can only access their own medical records.' });
        return;
      }

      const [appointments, consultations, prescriptions, labTests, labReports, admissions, invoices, payments, doctors, departments, wards, beds] =
        await Promise.all([
          repo.find('appointments', { patientId: patient._id }, { sort: { appointmentDate: -1 } }),
          repo.find('consultations', { patientId: patient._id }, { sort: { consultationDate: -1 } }),
          repo.find('prescriptions', { patientId: patient._id }, { sort: { prescriptionDate: -1 } }),
          repo.find('laboratory_tests', { patientId: patient._id }, { sort: { orderedDate: -1 } }),
          repo.find('laboratory_reports', { patientId: patient._id }, { sort: { reportDate: -1 } }),
          repo.find('admissions', { patientId: patient._id }, { sort: { admissionDate: -1 } }),
          repo.find('invoices', { patientId: patient._id }, { sort: { invoiceDate: -1 } }),
          repo.find('payments', { patientId: patient._id }, { sort: { paymentDate: -1 } }),
          repo.find('doctors'),
          repo.find('departments'),
          repo.find('wards'),
          repo.find('beds'),
        ]);

      const docMap = Object.fromEntries(doctors.map((d) => [d._id, d]));
      const deptMap = Object.fromEntries(departments.map((d) => [d._id, d]));
      const wardMap = Object.fromEntries(wards.map((w) => [w._id, w]));
      const bedMap = Object.fromEntries(beds.map((b) => [b._id, b]));
      const testMap = Object.fromEntries(labTests.map((t) => [t._id, t]));

      res.json({
        data: {
          ...patient,
          age: calculateAge(patient.dateOfBirth),
          appointments: appointments.map((a) => ({
            ...a,
            doctorName: docMap[a.doctorId]?.fullName || 'Assigned Doctor',
            departmentName: deptMap[a.departmentId]?.departmentName || 'General',
          })),
          consultations: consultations.map((c) => ({
            ...c,
            doctorName: docMap[c.doctorId]?.fullName || 'Doctor',
          })),
          prescriptions: prescriptions.map((rx) => ({
            ...rx,
            doctorName: docMap[rx.doctorId]?.fullName || 'Doctor',
            doctorQualification: docMap[rx.doctorId]?.qualification || '',
          })),
          labTests: labTests.map((t) => ({
            ...t,
            doctorName: docMap[t.doctorId]?.fullName || 'Doctor',
          })),
          labReports: labReports.map((r) => ({
            ...r,
            testName: testMap[r.testId]?.testName || 'Diagnostic Test',
            testCategory: testMap[r.testId]?.testCategory || '',
          })),
          admissions: admissions.map((adm) => ({
            ...adm,
            doctorName: docMap[adm.doctorId]?.fullName || 'Doctor',
            wardName: wardMap[adm.wardId]?.wardName || 'Ward',
            bedNumber: bedMap[adm.bedId]?.bedNumber || 'Bed',
          })),
          invoices,
          payments,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/patients/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor', 'Nurse', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const existing = await repo.findById('patients', String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Patient not found.' });
        return;
      }

      if (req.user!.role === 'Patient') {
        if (String(existing.userId) !== String(req.user!._id)) {
          res.status(403).json({ error: 'You may only update your own contact information.' });
          return;
        }
        // Patients can only update permitted contact info
        const permitted: Record<string, any> = {};
        if (req.body.phone !== undefined) permitted.phone = String(req.body.phone);
        if (req.body.address !== undefined) permitted.address = String(req.body.address);
        if (req.body.emergencyContact !== undefined) permitted.emergencyContact = req.body.emergencyContact;
        if (req.body.profileImage !== undefined) permitted.profileImage = String(req.body.profileImage);

        const updated = await repo.updateById('patients', existing._id, permitted);
        res.json({ data: { ...updated, age: calculateAge(updated.dateOfBirth) } });
        return;
      }

      const updates: Record<string, any> = {};
      const fields = ['fullName', 'dateOfBirth', 'gender', 'bloodGroup', 'phone', 'email', 'address', 'emergencyContact', 'profileImage', 'isArchived'];
      for (const f of fields) {
        if (req.body[f] !== undefined) updates[f] = req.body[f];
      }
      if (req.body.allergies !== undefined) {
        updates.allergies = Array.isArray(req.body.allergies)
          ? req.body.allergies
          : String(req.body.allergies).split(',').map((s) => s.trim()).filter(Boolean);
      }
      if (req.body.medicalConditions !== undefined) {
        updates.medicalConditions = Array.isArray(req.body.medicalConditions)
          ? req.body.medicalConditions
          : String(req.body.medicalConditions).split(',').map((s) => s.trim()).filter(Boolean);
      }

      const updated = await repo.updateById('patients', existing._id, updates);
      await recordAuditLog({
        req,
        action: 'UPDATE_PATIENT',
        module: 'Patients',
        recordId: existing.patientId,
        details: `Updated patient record ${existing.patientId}`,
      });
      res.json({ data: { ...updated, age: calculateAge(updated.dateOfBirth) } });
    } catch (err) {
      next(err);
    }
  }
);

// Soft-archive patient record (medical record retention compliance)
router.delete(
  '/patients/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const existing = await repo.findById('patients', String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Patient not found.' });
        return;
      }
      await repo.updateById('patients', existing._id, { isArchived: true });
      await recordAuditLog({
        req,
        action: 'ARCHIVE_PATIENT',
        module: 'Patients',
        recordId: existing.patientId,
        details: `Archived patient record ${existing.fullName} (${existing.patientId})`,
      });
      res.json({ message: 'Patient record archived successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// DEPARTMENTS ROUTES (/api/departments)
// ==========================================
router.get('/departments', protect, async (req, res, next) => {
  try {
    const [departments, doctors, appointments] = await Promise.all([
      repo.find('departments', {}, { sort: { departmentName: 1 } }),
      repo.find('doctors'),
      repo.find('appointments'),
    ]);

    const enriched = departments.map((dept) => {
      const deptDoctors = doctors.filter((d) => String(d.departmentId) === String(dept._id));
      const deptAppts = appointments.filter((a) => String(a.departmentId) === String(dept._id));
      const uniquePatients = new Set(deptAppts.map((a) => String(a.patientId))).size;
      return {
        ...dept,
        doctorCount: deptDoctors.length,
        appointmentCount: deptAppts.length,
        patientCount: uniquePatients,
        doctors: deptDoctors.map((d) => ({ _id: d._id, fullName: d.fullName, specialization: d.specialization, status: d.status })),
      };
    });

    res.json({ data: enriched });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/departments',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { departmentName, departmentCode, description, status } = req.body;
      if (!departmentName || !departmentCode) {
        res.status(400).json({ error: 'Department name and code are required.' });
        return;
      }
      const created = await repo.create('departments', {
        departmentName: String(departmentName),
        departmentCode: String(departmentCode).toUpperCase(),
        description: description ? String(description) : '',
        assignedDoctors: [],
        status: status || 'Active',
      });
      await recordAuditLog({
        req,
        action: 'CREATE_DEPARTMENT',
        module: 'Departments',
        recordId: created.departmentCode,
        details: `Created department ${created.departmentName}`,
      });
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/departments/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const updates: Record<string, any> = {};
      if (req.body.departmentName) updates.departmentName = String(req.body.departmentName);
      if (req.body.departmentCode) updates.departmentCode = String(req.body.departmentCode).toUpperCase();
      if (req.body.description !== undefined) updates.description = String(req.body.description);
      if (req.body.status) updates.status = req.body.status;
      if (Array.isArray(req.body.assignedDoctors)) updates.assignedDoctors = req.body.assignedDoctors;

      const updated = await repo.updateById('departments', String(req.params.id), updates);
      if (!updated) {
        res.status(404).json({ error: 'Department not found.' });
        return;
      }
      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/departments/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req, res, next) => {
    try {
      const updated = await repo.updateById('departments', String(req.params.id), { status: 'Inactive' });
      if (!updated) {
        res.status(404).json({ error: 'Department not found.' });
        return;
      }
      res.json({ message: 'Department deactivated.' });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// DOCTORS ROUTES (/api/doctors)
// ==========================================
router.get('/doctors', protect, async (req, res, next) => {
  try {
    const { search, departmentId, status } = req.query;
    const filter: Record<string, any> = {};
    if (departmentId && departmentId !== 'All') filter.departmentId = String(departmentId);
    if (status && status !== 'All') filter.status = String(status);

    const [doctors, departments] = await Promise.all([
      repo.find('doctors', filter, { sort: { createdAt: -1 } }),
      repo.find('departments'),
    ]);
    const deptMap = Object.fromEntries(departments.map((d) => [d._id, d]));

    const q = search ? String(search).toLowerCase() : '';
    const enriched = doctors
      .map((d) => ({
        ...d,
        departmentName: deptMap[d.departmentId]?.departmentName || 'General',
      }))
      .filter(
        (d) =>
          !q ||
          d.fullName.toLowerCase().includes(q) ||
          d.doctorId.toLowerCase().includes(q) ||
          d.specialization.toLowerCase().includes(q) ||
          d.departmentName.toLowerCase().includes(q)
      );

    res.json({ data: enriched, total: enriched.length });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/doctors',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const {
        fullName,
        gender,
        profileImage,
        specialization,
        qualification,
        experience,
        phone,
        email,
        departmentId,
        consultationFee,
        availability,
        status,
      } = req.body;

      if (!fullName || !specialization || !qualification || !departmentId || !phone || !email) {
        res.status(400).json({ error: 'Required doctor details are missing.' });
        return;
      }

      const count = await repo.count('doctors');
      const created = await repo.create('doctors', {
        doctorId: generateCode('DOC', count + 1),
        userId: null,
        fullName: String(fullName),
        gender: gender || 'Male',
        profileImage: profileImage || '',
        specialization: String(specialization),
        qualification: String(qualification),
        experience: Number(experience) || 0,
        phone: String(phone),
        email: String(email).toLowerCase(),
        departmentId: String(departmentId),
        consultationFee: Number(consultationFee) || 500,
        availability: {
          days: availability?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          startTime: availability?.startTime || '09:00',
          endTime: availability?.endTime || '17:00',
          slotDurationMinutes: Number(availability?.slotDurationMinutes) || 30,
        },
        status: status || 'Active',
      });

      await repo.updateById('departments', String(departmentId), {
        $push: { assignedDoctors: created._id },
      });

      await recordAuditLog({
        req,
        action: 'CREATE_DOCTOR',
        module: 'Doctors',
        recordId: created.doctorId,
        details: `Added doctor ${created.fullName} (${created.specialization})`,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/doctors/:id', protect, async (req, res, next) => {
  try {
    const doctor = await repo.findById('doctors', String(req.params.id));
    if (!doctor) {
      res.status(404).json({ error: 'Doctor not found.' });
      return;
    }
    const [dept, appointments] = await Promise.all([
      repo.findById('departments', doctor.departmentId),
      repo.find('appointments', { doctorId: doctor._id }, { sort: { appointmentDate: -1 }, limit: 20 }),
    ]);
    res.json({
      data: {
        ...doctor,
        departmentName: dept?.departmentName || 'General',
        recentAppointments: appointments,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/doctors/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const allowed = [
        'fullName',
        'gender',
        'profileImage',
        'specialization',
        'qualification',
        'experience',
        'phone',
        'email',
        'departmentId',
        'consultationFee',
        'availability',
        'status',
      ];
      const updates: Record<string, any> = {};
      for (const k of allowed) {
        if (req.body[k] !== undefined) updates[k] = req.body[k];
      }
      const updated = await repo.updateById('doctors', String(req.params.id), updates);
      if (!updated) {
        res.status(404).json({ error: 'Doctor not found.' });
        return;
      }
      await recordAuditLog({
        req,
        action: 'UPDATE_DOCTOR',
        module: 'Doctors',
        recordId: updated.doctorId,
        details: `Updated doctor ${updated.fullName}`,
      });
      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/doctors/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const updated = await repo.updateById('doctors', String(req.params.id), { status: 'Inactive' });
      if (!updated) {
        res.status(404).json({ error: 'Doctor not found.' });
        return;
      }
      await recordAuditLog({
        req,
        action: 'DEACTIVATE_DOCTOR',
        module: 'Doctors',
        recordId: updated.doctorId,
        details: `Deactivated doctor ${updated.fullName}`,
      });
      res.json({ message: 'Doctor deactivated successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// APPOINTMENTS ROUTES (/api/appointments)
// ==========================================
router.get('/appointments/slots', protect, async (req, res, next) => {
  try {
    const { doctorId, date } = req.query;
    if (!doctorId || !date) {
      res.status(400).json({ error: 'doctorId and date are required.' });
      return;
    }
    const doctor = await repo.findById('doctors', String(doctorId));
    if (!doctor) {
      res.status(404).json({ error: 'Doctor not found.' });
      return;
    }
    const existing = await repo.find('appointments', {
      doctorId: String(doctorId),
      appointmentDate: String(date),
      status: { $nin: ['Cancelled', 'No Show'] },
    });

    const startParts = (doctor.availability?.startTime || '09:00').split(':').map(Number);
    const endParts = (doctor.availability?.endTime || '17:00').split(':').map(Number);
    const step = Number(doctor.availability?.slotDurationMinutes || 30);
    const startMin = startParts[0] * 60 + startParts[1];
    const endMin = endParts[0] * 60 + endParts[1];

    const slots: { startTime: string; endTime: string; available: boolean }[] = [];
    for (let m = startMin; m + step <= endMin; m += step) {
      const sH = String(Math.floor(m / 60)).padStart(2, '0');
      const sM = String(m % 60).padStart(2, '0');
      const eH = String(Math.floor((m + step) / 60)).padStart(2, '0');
      const eM = String((m + step) % 60).padStart(2, '0');
      const st = `${sH}:${sM}`;
      const et = `${eH}:${eM}`;
      const isBooked = existing.some((a) => timesOverlap(st, et, a.startTime, a.endTime));
      slots.push({ startTime: st, endTime: et, available: !isBooked });
    }

    res.json({ slots, doctorStatus: doctor.status, availableDays: doctor.availability?.days || [] });
  } catch (err) {
    next(err);
  }
});

router.get('/appointments', protect, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as any);
    const { status, doctorId, departmentId, date, search } = req.query;
    const filter: Record<string, any> = {};

    if (req.user!.role === 'Patient') {
      const self = await getPatientForUser(req.user!._id);
      if (!self) {
        res.json({ data: [], total: 0, page: 1, totalPages: 1 });
        return;
      }
      filter.patientId = self._id;
    } else if (req.user!.role === 'Doctor') {
      const selfDoc = await repo.findOne('doctors', { userId: req.user!._id });
      if (selfDoc && !doctorId) filter.doctorId = selfDoc._id;
    }

    if (status && status !== 'All') filter.status = String(status);
    if (doctorId && doctorId !== 'All') filter.doctorId = String(doctorId);
    if (departmentId && departmentId !== 'All') filter.departmentId = String(departmentId);
    if (date) filter.appointmentDate = String(date);

    const [appointments, patients, doctors, departments] = await Promise.all([
      repo.find('appointments', filter, { sort: { appointmentDate: -1, startTime: 1 } }),
      repo.find('patients'),
      repo.find('doctors'),
      repo.find('departments'),
    ]);

    const patMap = Object.fromEntries(patients.map((p) => [p._id, p]));
    const docMap = Object.fromEntries(doctors.map((d) => [d._id, d]));
    const deptMap = Object.fromEntries(departments.map((d) => [d._id, d]));

    const q = search ? String(search).toLowerCase() : '';
    const enriched = appointments
      .map((a) => ({
        ...a,
        patientName: patMap[a.patientId]?.fullName || 'Unknown Patient',
        patientCode: patMap[a.patientId]?.patientId || '',
        doctorName: docMap[a.doctorId]?.fullName || 'Unknown Doctor',
        departmentName: deptMap[a.departmentId]?.departmentName || 'General',
        consultationFee: docMap[a.doctorId]?.consultationFee || 0,
      }))
      .filter(
        (a) =>
          !q ||
          a.appointmentId.toLowerCase().includes(q) ||
          a.patientName.toLowerCase().includes(q) ||
          a.doctorName.toLowerCase().includes(q) ||
          a.departmentName.toLowerCase().includes(q)
      );

    const total = enriched.length;
    res.json({
      data: enriched.slice(skip, skip + limit),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/appointments',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      let { patientId, doctorId, departmentId, appointmentDate, startTime, endTime, reason, isEmergency } = req.body;

      if (req.user!.role === 'Patient') {
        const self = await getPatientForUser(req.user!._id);
        if (!self) {
          res.status(400).json({ error: 'Patient profile not linked to your account.' });
          return;
        }
        patientId = self._id;
      }

      if (!patientId || !doctorId || !appointmentDate || !startTime) {
        res.status(400).json({ error: 'Patient, doctor, date, and start time are required.' });
        return;
      }

      const doctor = await repo.findById('doctors', String(doctorId));
      if (!doctor || doctor.status !== 'Active') {
        res.status(400).json({ error: 'Selected doctor is currently unavailable for booking.' });
        return;
      }

      if (!departmentId) departmentId = doctor.departmentId;
      if (!endTime) {
        const [h, m] = String(startTime).split(':').map(Number);
        const totalM = h * 60 + m + (doctor.availability?.slotDurationMinutes || 30);
        endTime = `${String(Math.floor(totalM / 60)).padStart(2, '0')}:${String(totalM % 60).padStart(2, '0')}`;
      }

      // Backend overlap validation: prevent double-booking the same doctor
      const sameDayAppts = await repo.find('appointments', {
        doctorId: String(doctorId),
        appointmentDate: String(appointmentDate),
        status: { $nin: ['Cancelled', 'No Show'] },
      });

      const conflict = sameDayAppts.find((a) => timesOverlap(startTime, endTime, a.startTime, a.endTime));
      if (conflict) {
        res.status(409).json({
          error: `Doctor already has an appointment (${conflict.startTime}–${conflict.endTime}) on ${appointmentDate}. Please choose another time slot.`,
        });
        return;
      }

      const count = await repo.count('appointments');
      const created = await repo.create('appointments', {
        appointmentId: generateCode('APT', count + 1),
        patientId: String(patientId),
        doctorId: String(doctorId),
        departmentId: String(departmentId),
        appointmentDate: String(appointmentDate),
        startTime: String(startTime),
        endTime: String(endTime),
        reason: reason ? String(reason) : '',
        isEmergency: Boolean(isEmergency),
        status: req.user!.role === 'Patient' ? 'Pending' : 'Confirmed',
      });

      const patient = await repo.findById('patients', String(patientId));
      await createNotification({
        targetRoles: ['Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor'],
        title: 'New Appointment Booked',
        message: `${patient?.fullName || 'Patient'} booked with ${doctor.fullName} on ${appointmentDate} at ${startTime}.`,
        notificationType: 'New Appointment',
      });

      if (patient?.userId) {
        await createNotification({
          userId: patient.userId,
          targetRoles: ['Patient'],
          title: 'Appointment Scheduled',
          message: `Your appointment (${created.appointmentId}) with ${doctor.fullName} is set for ${appointmentDate} at ${startTime}.`,
          notificationType: 'Appointment Confirmation',
        });
      }

      await recordAuditLog({
        req,
        action: 'BOOK_APPOINTMENT',
        module: 'Appointments',
        recordId: created.appointmentId,
        details: `Booked ${created.appointmentId} for ${patient?.fullName} with ${doctor.fullName}`,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/appointments/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Receptionist', 'Doctor', 'Nurse', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const existing = await repo.findById('appointments', String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }

      if (req.user!.role === 'Patient') {
        const self = await getPatientForUser(req.user!._id);
        if (!self || String(existing.patientId) !== String(self._id)) {
          res.status(403).json({ error: 'You may only manage your own appointments.' });
          return;
        }
        // Patients may only cancel or reschedule
        if (req.body.status && req.body.status !== 'Cancelled') {
          res.status(403).json({ error: 'Patients can only cancel their appointments.' });
          return;
        }
      }

      const updates: Record<string, any> = {};
      if (req.body.status) {
        if (!APPOINTMENT_STATUSES.includes(req.body.status)) {
          res.status(400).json({ error: 'Invalid appointment status.' });
          return;
        }
        updates.status = req.body.status;
      }

      // Check overlap if rescheduling
      if (req.body.appointmentDate || req.body.startTime || req.body.endTime || req.body.doctorId) {
        const nextDoc = String(req.body.doctorId || existing.doctorId);
        const nextDate = String(req.body.appointmentDate || existing.appointmentDate);
        const nextStart = String(req.body.startTime || existing.startTime);
        const nextEnd = String(req.body.endTime || existing.endTime);

        const sameDay = await repo.find('appointments', {
          doctorId: nextDoc,
          appointmentDate: nextDate,
          status: { $nin: ['Cancelled', 'No Show'] },
        });
        const conflict = sameDay.find(
          (a) => String(a._id) !== String(existing._id) && timesOverlap(nextStart, nextEnd, a.startTime, a.endTime)
        );
        if (conflict) {
          res.status(409).json({ error: `Time slot overlaps with existing appointment ${conflict.appointmentId}.` });
          return;
        }
        updates.doctorId = nextDoc;
        updates.appointmentDate = nextDate;
        updates.startTime = nextStart;
        updates.endTime = nextEnd;
      }
      if (req.body.reason !== undefined) updates.reason = String(req.body.reason);

      const updated = await repo.updateById('appointments', existing._id, updates);

      if (updates.status === 'Cancelled') {
        await createNotification({
          targetRoles: ['Receptionist', 'Doctor', 'Hospital Admin'],
          title: 'Appointment Cancelled',
          message: `Appointment ${existing.appointmentId} on ${existing.appointmentDate} was cancelled.`,
          notificationType: 'Appointment Cancellation',
        });
      }

      await recordAuditLog({
        req,
        action: 'UPDATE_APPOINTMENT',
        module: 'Appointments',
        recordId: existing.appointmentId,
        details: `Updated status/schedule for ${existing.appointmentId} -> ${updated.status}`,
      });

      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/appointments/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Receptionist'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const updated = await repo.updateById('appointments', String(req.params.id), { status: 'Cancelled' });
      if (!updated) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
      res.json({ message: 'Appointment cancelled.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
