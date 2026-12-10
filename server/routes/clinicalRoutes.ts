import { Router } from 'express';
import { repo } from '../services/repository.ts';
import { protect, type AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { authorize } from '../middleware/roleMiddleware.ts';
import { recordAuditLog, createNotification } from '../services/auditService.ts';
import { generateCode, parsePagination } from '../utils/helpers.ts';
import { WARD_TYPES } from '../models/index.ts';

const router = Router();

// ==========================================
// OPD CONSULTATIONS (/api/consultations)
// ==========================================
router.get(
  '/consultations',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Nurse', 'Receptionist', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { page, limit, skip } = parsePagination(req.query as any);
      const filter: Record<string, any> = {};

      if (req.user!.role === 'Patient') {
        const self = await repo.findOne('patients', { userId: req.user!._id });
        if (!self) {
          res.json({ data: [], total: 0, page: 1, totalPages: 1 });
          return;
        }
        filter.patientId = self._id;
      } else if (req.query.patientId) {
        filter.patientId = String(req.query.patientId);
      }

      const [consultations, patients, doctors] = await Promise.all([
        repo.find('consultations', filter, { sort: { consultationDate: -1 } }),
        repo.find('patients'),
        repo.find('doctors'),
      ]);

      const patMap = Object.fromEntries(patients.map((p) => [p._id, p]));
      const docMap = Object.fromEntries(doctors.map((d) => [d._id, d]));

      const q = req.query.search ? String(req.query.search).toLowerCase() : '';
      const enriched = consultations
        .map((c) => ({
          ...c,
          patientName: patMap[c.patientId]?.fullName || 'Unknown Patient',
          patientCode: patMap[c.patientId]?.patientId || '',
          doctorName: docMap[c.doctorId]?.fullName || 'Doctor',
        }))
        .filter(
          (c) =>
            !q ||
            c.consultationId.toLowerCase().includes(q) ||
            c.patientName.toLowerCase().includes(q) ||
            c.diagnosis.toLowerCase().includes(q)
        );

      res.json({
        data: enriched.slice(skip, skip + limit),
        total: enriched.length,
        page,
        totalPages: Math.max(1, Math.ceil(enriched.length / limit)),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/consultations',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { patientId, doctorId, appointmentId, symptoms, complaints, diagnosis, clinicalNotes, treatmentPlan, vitals, followUpDate } =
        req.body;
      if (!patientId || !doctorId || !symptoms || !diagnosis) {
        res.status(400).json({ error: 'Patient, doctor, symptoms, and diagnosis are required.' });
        return;
      }

      const count = await repo.count('consultations');
      const created = await repo.create('consultations', {
        consultationId: generateCode('CON', count + 1),
        patientId: String(patientId),
        doctorId: String(doctorId),
        appointmentId: appointmentId || null,
        symptoms: String(symptoms),
        complaints: complaints ? String(complaints) : '',
        diagnosis: String(diagnosis),
        clinicalNotes: clinicalNotes ? String(clinicalNotes) : '',
        treatmentPlan: treatmentPlan ? String(treatmentPlan) : '',
        vitals: vitals || {},
        followUpDate: followUpDate || '',
        consultationDate: new Date().toISOString(),
      });

      if (appointmentId) {
        await repo.updateById('appointments', String(appointmentId), { status: 'Completed' });
      }

      await recordAuditLog({
        req,
        action: 'CREATE_CONSULTATION',
        module: 'OPD',
        recordId: created.consultationId,
        details: `Recorded OPD consultation ${created.consultationId}`,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// DIGITAL PRESCRIPTIONS (/api/prescriptions)
// ==========================================
router.get(
  '/prescriptions',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Pharmacist', 'Nurse', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { page, limit, skip } = parsePagination(req.query as any);
      const filter: Record<string, any> = {};

      if (req.user!.role === 'Patient') {
        const self = await repo.findOne('patients', { userId: req.user!._id });
        if (!self) {
          res.json({ data: [], total: 0, page: 1, totalPages: 1 });
          return;
        }
        filter.patientId = self._id;
      } else if (req.query.patientId) {
        filter.patientId = String(req.query.patientId);
      }

      const [prescriptions, patients, doctors] = await Promise.all([
        repo.find('prescriptions', filter, { sort: { prescriptionDate: -1 } }),
        repo.find('patients'),
        repo.find('doctors'),
      ]);

      const patMap = Object.fromEntries(patients.map((p) => [p._id, p]));
      const docMap = Object.fromEntries(doctors.map((d) => [d._id, d]));

      const q = req.query.search ? String(req.query.search).toLowerCase() : '';
      const enriched = prescriptions
        .map((rx) => ({
          ...rx,
          patientName: patMap[rx.patientId]?.fullName || 'Unknown',
          patientCode: patMap[rx.patientId]?.patientId || '',
          patientGender: patMap[rx.patientId]?.gender || '',
          patientDob: patMap[rx.patientId]?.dateOfBirth || '',
          doctorName: docMap[rx.doctorId]?.fullName || 'Doctor',
          doctorQualification: docMap[rx.doctorId]?.qualification || '',
          doctorSpecialization: docMap[rx.doctorId]?.specialization || '',
        }))
        .filter(
          (rx) =>
            !q ||
            rx.prescriptionId.toLowerCase().includes(q) ||
            rx.patientName.toLowerCase().includes(q) ||
            rx.diagnosis.toLowerCase().includes(q)
        );

      res.json({
        data: enriched.slice(skip, skip + limit),
        total: enriched.length,
        page,
        totalPages: Math.max(1, Math.ceil(enriched.length / limit)),
      });
    } catch (err) {
      next(err);
    }
  }
);

// Only authorized Doctors (and Super Admin for oversight) can create/modify prescriptions
router.post(
  '/prescriptions',
  protect,
  authorize('Doctor', 'Super Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { patientId, doctorId, consultationId, diagnosis, medicines, instructions, followUpDate } = req.body;
      if (!patientId || !doctorId || !diagnosis || !Array.isArray(medicines) || medicines.length === 0) {
        res.status(400).json({ error: 'Patient, doctor, diagnosis, and at least one medicine are required.' });
        return;
      }

      const count = await repo.count('prescriptions');
      const firstMed = medicines[0];
      const created = await repo.create('prescriptions', {
        prescriptionId: generateCode('RX', count + 1),
        patientId: String(patientId),
        doctorId: String(doctorId),
        consultationId: consultationId || null,
        diagnosis: String(diagnosis),
        medicines: medicines.map((m: any) => ({
          medicineName: String(m.medicineName),
          dosage: String(m.dosage),
          frequency: String(m.frequency),
          duration: String(m.duration),
          instructions: m.instructions ? String(m.instructions) : '',
        })),
        dosage: String(firstMed.dosage || ''),
        frequency: String(firstMed.frequency || ''),
        duration: String(firstMed.duration || ''),
        instructions: instructions ? String(instructions) : '',
        followUpDate: followUpDate || '',
        dispensed: false,
        prescriptionDate: new Date().toISOString(),
      });

      await recordAuditLog({
        req,
        action: 'CREATE_PRESCRIPTION',
        module: 'Prescriptions',
        recordId: created.prescriptionId,
        details: `Issued digital prescription ${created.prescriptionId} (${medicines.length} medicines)`,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/prescriptions/:id',
  protect,
  authorize('Doctor', 'Super Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const updates: Record<string, any> = {};
      if (req.body.diagnosis) updates.diagnosis = String(req.body.diagnosis);
      if (Array.isArray(req.body.medicines)) updates.medicines = req.body.medicines;
      if (req.body.instructions !== undefined) updates.instructions = String(req.body.instructions);
      if (req.body.followUpDate !== undefined) updates.followUpDate = String(req.body.followUpDate);

      const updated = await repo.updateById('prescriptions', String(req.params.id), updates);
      if (!updated) {
        res.status(404).json({ error: 'Prescription not found.' });
        return;
      }
      await recordAuditLog({
        req,
        action: 'UPDATE_PRESCRIPTION',
        module: 'Prescriptions',
        recordId: updated.prescriptionId,
        details: `Modified prescription ${updated.prescriptionId}`,
      });
      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// WARDS, ROOMS & BEDS (/api/wards, /api/rooms, /api/beds)
// ==========================================
router.get('/wards', protect, async (_req, res, next) => {
  try {
    const [wards, rooms, beds] = await Promise.all([
      repo.find('wards', {}, { sort: { wardName: 1 } }),
      repo.find('rooms'),
      repo.find('beds'),
    ]);
    const enriched = wards.map((w) => {
      const wardBeds = beds.filter((b) => String(b.wardId) === String(w._id));
      const wardRooms = rooms.filter((r) => String(r.wardId) === String(w._id));
      return {
        ...w,
        roomCount: wardRooms.length,
        totalBeds: wardBeds.length,
        availableBeds: wardBeds.filter((b) => b.bedStatus === 'Available').length,
        occupiedBeds: wardBeds.filter((b) => b.bedStatus === 'Occupied').length,
        maintenanceBeds: wardBeds.filter((b) => b.bedStatus === 'Maintenance').length,
      };
    });
    res.json({ data: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/wards', protect, authorize('Super Admin', 'Hospital Admin'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { wardName, wardType, description, dailyCharge } = req.body;
    if (!wardName || !wardType || !WARD_TYPES.includes(wardType)) {
      res.status(400).json({ error: 'Valid ward name and ward type are required.' });
      return;
    }
    const created = await repo.create('wards', {
      wardName: String(wardName),
      wardType,
      description: description ? String(description) : '',
      dailyCharge: Number(dailyCharge) || 1500,
      status: 'Active',
    });
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

router.get('/rooms', protect, async (req, res, next) => {
  try {
    const filter: Record<string, any> = {};
    if (req.query.wardId) filter.wardId = String(req.query.wardId);
    const [rooms, wards] = await Promise.all([repo.find('rooms', filter), repo.find('wards')]);
    const wardMap = Object.fromEntries(wards.map((w) => [w._id, w]));
    res.json({
      data: rooms.map((r) => ({ ...r, wardName: wardMap[r.wardId]?.wardName || 'Ward' })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/rooms', protect, authorize('Super Admin', 'Hospital Admin'), async (req, res, next) => {
  try {
    const { roomNumber, wardId, roomType, capacity } = req.body;
    if (!roomNumber || !wardId) {
      res.status(400).json({ error: 'Room number and ward are required.' });
      return;
    }
    const created = await repo.create('rooms', {
      roomNumber: String(roomNumber),
      wardId: String(wardId),
      roomType: roomType || 'Standard',
      capacity: Math.max(1, Number(capacity) || 2),
      status: 'Active',
    });
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

router.get('/beds', protect, async (req, res, next) => {
  try {
    const filter: Record<string, any> = {};
    if (req.query.wardId && req.query.wardId !== 'All') filter.wardId = String(req.query.wardId);
    if (req.query.bedStatus && req.query.bedStatus !== 'All') filter.bedStatus = String(req.query.bedStatus);

    const [beds, rooms, wards, admissions, patients] = await Promise.all([
      repo.find('beds', filter, { sort: { bedNumber: 1 } }),
      repo.find('rooms'),
      repo.find('wards'),
      repo.find('admissions', { admissionStatus: 'Admitted' }),
      repo.find('patients'),
    ]);

    const roomMap = Object.fromEntries(rooms.map((r) => [r._id, r]));
    const wardMap = Object.fromEntries(wards.map((w) => [w._id, w]));
    const patMap = Object.fromEntries(patients.map((p) => [p._id, p]));
    const admByBed = Object.fromEntries(admissions.map((a) => [String(a.bedId), a]));

    res.json({
      data: beds.map((b) => {
        const activeAdm = admByBed[String(b._id)];
        return {
          ...b,
          roomNumber: roomMap[b.roomId]?.roomNumber || 'Room',
          wardName: wardMap[b.wardId]?.wardName || 'Ward',
          wardType: wardMap[b.wardId]?.wardType || '',
          dailyCharge: wardMap[b.wardId]?.dailyCharge || 0,
          occupiedByPatient: activeAdm ? patMap[activeAdm.patientId]?.fullName || 'Patient' : null,
          activeAdmissionCode: activeAdm?.admissionId || null,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/beds', protect, authorize('Super Admin', 'Hospital Admin'), async (req, res, next) => {
  try {
    const { bedNumber, roomId, wardId, bedStatus } = req.body;
    if (!bedNumber || !roomId || !wardId) {
      res.status(400).json({ error: 'Bed number, room, and ward are required.' });
      return;
    }
    const created = await repo.create('beds', {
      bedNumber: String(bedNumber),
      roomId: String(roomId),
      wardId: String(wardId),
      bedStatus: bedStatus || 'Available',
      currentAdmissionId: null,
    });
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/beds/:id', protect, authorize('Super Admin', 'Hospital Admin', 'Nurse'), async (req, res, next) => {
  try {
    const existing = await repo.findById('beds', String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'Bed not found.' });
      return;
    }
    if (existing.bedStatus === 'Occupied' && req.body.bedStatus !== 'Occupied') {
      const activeAdm = await repo.findOne('admissions', { bedId: existing._id, admissionStatus: 'Admitted' });
      if (activeAdm) {
        res.status(409).json({ error: 'Cannot change status of an occupied bed while an active admission exists. Discharge or transfer the patient first.' });
        return;
      }
    }
    const updated = await repo.updateById('beds', existing._id, {
      bedStatus: req.body.bedStatus || existing.bedStatus,
    });
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// IPD ADMISSIONS (/api/admissions)
// ==========================================
router.get(
  '/admissions',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Nurse', 'Receptionist', 'Accountant', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const filter: Record<string, any> = {};
      if (req.user!.role === 'Patient') {
        const self = await repo.findOne('patients', { userId: req.user!._id });
        if (!self) {
          res.json({ data: [] });
          return;
        }
        filter.patientId = self._id;
      } else if (req.query.status && req.query.status !== 'All') {
        filter.admissionStatus = String(req.query.status);
      }

      const [admissions, patients, doctors, wards, rooms, beds] = await Promise.all([
        repo.find('admissions', filter, { sort: { admissionDate: -1 } }),
        repo.find('patients'),
        repo.find('doctors'),
        repo.find('wards'),
        repo.find('rooms'),
        repo.find('beds'),
      ]);

      const patMap = Object.fromEntries(patients.map((p) => [p._id, p]));
      const docMap = Object.fromEntries(doctors.map((d) => [d._id, d]));
      const wardMap = Object.fromEntries(wards.map((w) => [w._id, w]));
      const roomMap = Object.fromEntries(rooms.map((r) => [r._id, r]));
      const bedMap = Object.fromEntries(beds.map((b) => [b._id, b]));

      const enriched = admissions.map((a) => ({
        ...a,
        patientName: patMap[a.patientId]?.fullName || 'Unknown',
        patientCode: patMap[a.patientId]?.patientId || '',
        doctorName: docMap[a.doctorId]?.fullName || 'Doctor',
        wardName: wardMap[a.wardId]?.wardName || 'Ward',
        wardType: wardMap[a.wardId]?.wardType || '',
        roomNumber: roomMap[a.roomId]?.roomNumber || '',
        bedNumber: bedMap[a.bedId]?.bedNumber || '',
      }));

      res.json({ data: enriched });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/admissions',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Receptionist', 'Nurse'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { patientId, doctorId, wardId, roomId, bedId, diagnosis, treatmentNotes, isEmergency } = req.body;
      if (!patientId || !doctorId || !bedId || !diagnosis) {
        res.status(400).json({ error: 'Patient, doctor, bed, and admitting diagnosis are required.' });
        return;
      }

      const bed = await repo.findById('beds', String(bedId));
      if (!bed) {
        res.status(404).json({ error: 'Selected bed not found.' });
        return;
      }
      // Strict single-occupancy check
      const existingActive = await repo.findOne('admissions', { bedId: bed._id, admissionStatus: 'Admitted' });
      if (bed.bedStatus !== 'Available' || existingActive) {
        res.status(409).json({
          error: `Bed ${bed.bedNumber} is currently ${bed.bedStatus} and cannot be assigned to multiple active patients.`,
        });
        return;
      }

      const count = await repo.count('admissions');
      const created = await repo.create('admissions', {
        admissionId: generateCode('ADM', count + 1),
        patientId: String(patientId),
        doctorId: String(doctorId),
        wardId: String(wardId || bed.wardId),
        roomId: String(roomId || bed.roomId),
        bedId: bed._id,
        admissionDate: new Date().toISOString(),
        diagnosis: String(diagnosis),
        treatmentNotes: treatmentNotes ? String(treatmentNotes) : '',
        isEmergency: Boolean(isEmergency),
        nursingNotes: [],
        vitalsLogs: [],
        admissionStatus: 'Admitted',
        dischargeDate: null,
        dischargeSummary: '',
      });

      await repo.updateById('beds', bed._id, {
        bedStatus: 'Occupied',
        currentAdmissionId: created._id,
      });

      const patient = await repo.findById('patients', String(patientId));
      await createNotification({
        targetRoles: ['Super Admin', 'Hospital Admin', 'Doctor', 'Nurse'],
        title: 'Patient Admitted (IPD)',
        message: `${patient?.fullName || 'Patient'} admitted under ${created.admissionId} to Bed ${bed.bedNumber}.`,
        notificationType: 'Patient Admission',
      });

      await recordAuditLog({
        req,
        action: 'ADMIT_PATIENT',
        module: 'IPD',
        recordId: created.admissionId,
        details: `Admitted ${patient?.fullName} to Bed ${bed.bedNumber}`,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/admissions/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Nurse'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const existing = await repo.findById('admissions', String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Admission not found.' });
        return;
      }

      const updates: Record<string, any> = {};
      if (req.body.diagnosis) updates.diagnosis = String(req.body.diagnosis);
      if (req.body.treatmentNotes !== undefined) updates.treatmentNotes = String(req.body.treatmentNotes);

      // Bed transfer handling
      if (req.body.transferBedId && String(req.body.transferBedId) !== String(existing.bedId)) {
        const targetBed = await repo.findById('beds', String(req.body.transferBedId));
        if (!targetBed || targetBed.bedStatus !== 'Available') {
          res.status(409).json({ error: 'Target transfer bed is not available.' });
          return;
        }
        await repo.updateById('beds', existing.bedId, { bedStatus: 'Available', currentAdmissionId: null });
        await repo.updateById('beds', targetBed._id, { bedStatus: 'Occupied', currentAdmissionId: existing._id });
        updates.bedId = targetBed._id;
        updates.roomId = targetBed.roomId;
        updates.wardId = targetBed.wardId;
      }

      if (req.body.nursingNote) {
        updates.$push = {
          ...(updates.$push || {}),
          nursingNotes: {
            note: String(req.body.nursingNote),
            recordedBy: req.user!.name,
            recordedAt: new Date().toISOString(),
          },
        };
      }

      if (req.body.vitals) {
        updates.$push = {
          ...(updates.$push || {}),
          vitalsLogs: {
            bloodPressure: String(req.body.vitals.bloodPressure || ''),
            pulse: String(req.body.vitals.pulse || ''),
            temperature: String(req.body.vitals.temperature || ''),
            spo2: String(req.body.vitals.spo2 || ''),
            respiratoryRate: String(req.body.vitals.respiratoryRate || ''),
            recordedBy: req.user!.name,
            recordedAt: new Date().toISOString(),
          },
        };
      }

      const updated = await repo.updateById('admissions', existing._id, updates);
      await recordAuditLog({
        req,
        action: 'UPDATE_ADMISSION',
        module: 'IPD',
        recordId: existing.admissionId,
        details: `Updated IPD record ${existing.admissionId}`,
      });
      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/admissions/:id/discharge',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const existing = await repo.findById('admissions', String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Admission not found.' });
        return;
      }
      if (existing.admissionStatus === 'Discharged') {
        res.status(400).json({ error: 'Patient is already discharged.' });
        return;
      }

      const { dischargeSummary } = req.body;
      const updated = await repo.updateById('admissions', existing._id, {
        admissionStatus: 'Discharged',
        dischargeDate: new Date().toISOString(),
        dischargeSummary: dischargeSummary ? String(dischargeSummary) : 'Discharged in stable condition.',
      });

      // Release bed
      await repo.updateById('beds', existing.bedId, {
        bedStatus: 'Available',
        currentAdmissionId: null,
      });

      const patient = await repo.findById('patients', existing.patientId);
      await createNotification({
        targetRoles: ['Super Admin', 'Hospital Admin', 'Nurse', 'Accountant'],
        title: 'Patient Discharged',
        message: `${patient?.fullName || 'Patient'} (${existing.admissionId}) discharged and bed released.`,
        notificationType: 'Patient Discharge',
      });

      await recordAuditLog({
        req,
        action: 'DISCHARGE_PATIENT',
        module: 'IPD',
        recordId: existing.admissionId,
        details: `Discharged ${patient?.fullName} and released bed`,
      });

      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
