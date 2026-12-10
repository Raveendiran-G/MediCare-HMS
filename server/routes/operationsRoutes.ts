import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { Router } from 'express';
import { repo } from '../services/repository.ts';
import { protect, getJwtSecret, type AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { authorize } from '../middleware/roleMiddleware.ts';
import { secureUpload, resolveSafeUploadPath } from '../middleware/uploadMiddleware.ts';
import { recordAuditLog, createNotification } from '../services/auditService.ts';
import { ensureHospitalSettings } from '../services/seedService.ts';
import { generateCode, parsePagination } from '../utils/helpers.ts';
import { LAB_TEST_CATEGORIES, LAB_TEST_STATUSES, PAYMENT_METHODS, STAFF_CATEGORIES } from '../models/index.ts';

const router = Router();

// ==========================================
// PHARMACY ROUTES (/api/medicines & /api/pharmacy/*)
// ==========================================
router.get(
  '/medicines',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Pharmacist', 'Doctor', 'Nurse'),
  async (req, res, next) => {
    try {
      const [medicines, batches] = await Promise.all([
        repo.find('medicines', {}, { sort: { medicineName: 1 } }),
        repo.find('medicine_batches'),
      ]);

      const now = Date.now();
      const soonCutoff = now + 45 * 86400000;
      const q = req.query.search ? String(req.query.search).toLowerCase() : '';
      const category = req.query.category ? String(req.query.category) : 'All';

      const enriched = medicines
        .map((m) => {
          const medBatches = batches.filter((b) => String(b.medicineId) === String(m._id));
          const totalQuantity = medBatches.reduce((sum, b) => sum + (Number(b.quantity) || 0), 0);
          const nearestExpiry = medBatches
            .filter((b) => Number(b.quantity) > 0)
            .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime())[0];

          const isExpired = medBatches.some((b) => Number(b.quantity) > 0 && new Date(b.expiryDate).getTime() < now);
          const isExpiringSoon = medBatches.some(
            (b) =>
              Number(b.quantity) > 0 &&
              new Date(b.expiryDate).getTime() >= now &&
              new Date(b.expiryDate).getTime() <= soonCutoff
          );
          const stockStatus =
            totalQuantity === 0
              ? 'Out of Stock'
              : totalQuantity <= Number(m.minimumStock)
              ? 'Low Stock'
              : 'In Stock';

          return {
            ...m,
            totalQuantity,
            batches: medBatches,
            nearestExpiry: nearestExpiry?.expiryDate || null,
            sellingPrice: nearestExpiry?.sellingPrice || medBatches[0]?.sellingPrice || 0,
            purchasePrice: nearestExpiry?.purchasePrice || medBatches[0]?.purchasePrice || 0,
            stockStatus,
            isExpired,
            isExpiringSoon,
          };
        })
        .filter((m) => {
          if (category !== 'All' && m.category !== category) return false;
          if (!q) return true;
          return (
            m.medicineName.toLowerCase().includes(q) ||
            m.genericName.toLowerCase().includes(q) ||
            m.medicineId.toLowerCase().includes(q) ||
            m.manufacturer.toLowerCase().includes(q)
          );
        });

      res.json({ data: enriched });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/medicines',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Pharmacist'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const {
        medicineName,
        genericName,
        category,
        manufacturer,
        supplierName,
        minimumStock,
        batchNumber,
        expiryDate,
        purchasePrice,
        sellingPrice,
        quantity,
      } = req.body;

      if (!medicineName || !genericName || !category || !manufacturer) {
        res.status(400).json({ error: 'Medicine name, generic name, category, and manufacturer are required.' });
        return;
      }

      const count = await repo.count('medicines');
      const created = await repo.create('medicines', {
        medicineId: `MED-${String(count + 1).padStart(3, '0')}`,
        medicineName: String(medicineName),
        genericName: String(genericName),
        category: String(category),
        manufacturer: String(manufacturer),
        supplierName: supplierName ? String(supplierName) : '',
        minimumStock: Number(minimumStock) || 20,
        status: 'Active',
      });

      if (batchNumber && expiryDate) {
        await repo.create('medicine_batches', {
          medicineId: created._id,
          batchNumber: String(batchNumber),
          expiryDate: new Date(expiryDate).toISOString(),
          purchasePrice: Number(purchasePrice) || 0,
          sellingPrice: Number(sellingPrice) || 0,
          quantity: Math.max(0, Number(quantity) || 0),
          supplierId: supplierName ? String(supplierName) : '',
        });
      }

      await recordAuditLog({
        req,
        action: 'CREATE_MEDICINE',
        module: 'Pharmacy',
        recordId: created.medicineId,
        details: `Added medicine ${created.medicineName}`,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/medicines/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Pharmacist'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const allowed = ['medicineName', 'genericName', 'category', 'manufacturer', 'supplierName', 'minimumStock', 'status'];
      const updates: Record<string, any> = {};
      for (const k of allowed) {
        if (req.body[k] !== undefined) updates[k] = req.body[k];
      }
      const updated = await repo.updateById('medicines', String(req.params.id), updates);
      if (!updated) {
        res.status(404).json({ error: 'Medicine not found.' });
        return;
      }
      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/pharmacy/batches',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Pharmacist'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { medicineId, batchNumber, expiryDate, purchasePrice, sellingPrice, quantity, supplierId } = req.body;
      if (!medicineId || !batchNumber || !expiryDate || quantity === undefined) {
        res.status(400).json({ error: 'Medicine, batch number, expiry date, and quantity are required.' });
        return;
      }
      const batch = await repo.create('medicine_batches', {
        medicineId: String(medicineId),
        batchNumber: String(batchNumber),
        expiryDate: new Date(expiryDate).toISOString(),
        purchasePrice: Number(purchasePrice) || 0,
        sellingPrice: Number(sellingPrice) || 0,
        quantity: Math.max(0, Number(quantity)),
        supplierId: supplierId ? String(supplierId) : '',
      });

      await recordAuditLog({
        req,
        action: 'ADD_PHARMACY_BATCH',
        module: 'Pharmacy',
        recordId: batch.batchNumber,
        details: `Added stock batch ${batch.batchNumber} (+${batch.quantity} units)`,
      });

      res.status(201).json({ data: batch });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/pharmacy/stock',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Pharmacist', 'Doctor'),
  async (_req, res, next) => {
    try {
      const [medicines, batches, sales] = await Promise.all([
        repo.find('medicines'),
        repo.find('medicine_batches'),
        repo.find('pharmacy_sales', {}, { sort: { saleDate: -1 }, limit: 30 }),
      ]);
      const medMap = Object.fromEntries(medicines.map((m) => [m._id, m]));
      const now = Date.now();
      const soonCutoff = now + 45 * 86400000;

      const lowStock: any[] = [];
      const outOfStock: any[] = [];
      const expiringSoon: any[] = [];
      const expired: any[] = [];

      for (const m of medicines) {
        const mb = batches.filter((b) => String(b.medicineId) === String(m._id));
        const qty = mb.reduce((s, b) => s + (Number(b.quantity) || 0), 0);
        if (qty === 0) outOfStock.push({ ...m, totalQuantity: 0 });
        else if (qty <= Number(m.minimumStock)) lowStock.push({ ...m, totalQuantity: qty });
      }

      for (const b of batches) {
        if (Number(b.quantity) <= 0) continue;
        const exp = new Date(b.expiryDate).getTime();
        const item = { ...b, medicineName: medMap[b.medicineId]?.medicineName || 'Medicine' };
        if (exp < now) expired.push(item);
        else if (exp <= soonCutoff) expiringSoon.push(item);
      }

      res.json({
        summary: {
          totalMedicines: medicines.length,
          lowStockCount: lowStock.length,
          outOfStockCount: outOfStock.length,
          expiringSoonCount: expiringSoon.length,
          expiredCount: expired.length,
        },
        alerts: { lowStock, outOfStock, expiringSoon, expired },
        recentSales: sales,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/pharmacy/sales',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Pharmacist'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { patientId, prescriptionId, items, paymentStatus } = req.body;
      if (!patientId || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Patient and at least one medicine item are required.' });
        return;
      }

      const saleLines: any[] = [];
      let totalAmount = 0;

      for (const item of items) {
        const batch = await repo.findById('medicine_batches', String(item.batchId));
        if (!batch) {
          res.status(404).json({ error: 'Selected medicine batch not found.' });
          return;
        }
        const qty = Math.max(1, Number(item.quantity) || 1);
        if (Number(batch.quantity) < qty) {
          res.status(400).json({
            error: `Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.quantity}`,
          });
          return;
        }
        const med = await repo.findById('medicines', batch.medicineId);
        const subtotal = qty * Number(batch.sellingPrice);
        totalAmount += subtotal;

        // Deduct inventory
        await repo.updateById('medicine_batches', batch._id, {
          quantity: Number(batch.quantity) - qty,
        });

        // Trigger low-stock notification if threshold crossed
        if (med) {
          const allBatches = await repo.find('medicine_batches', { medicineId: med._id });
          const remaining = allBatches.reduce((s, b) => s + (Number(b.quantity) || 0), 0);
          if (remaining <= Number(med.minimumStock)) {
            await createNotification({
              targetRoles: ['Super Admin', 'Hospital Admin', 'Pharmacist'],
              title: remaining === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
              message: `${med.medicineName} remaining stock is ${remaining} (minimum: ${med.minimumStock}).`,
              notificationType: 'Low Medicine Stock',
            });
          }
        }

        saleLines.push({
          medicineId: batch.medicineId,
          batchId: batch._id,
          medicineName: med?.medicineName || 'Medicine',
          batchNumber: batch.batchNumber,
          quantity: qty,
          unitPrice: Number(batch.sellingPrice),
          subtotal,
        });
      }

      const count = await repo.count('pharmacy_sales');
      const sale = await repo.create('pharmacy_sales', {
        saleId: generateCode('SAL', count + 1),
        patientId: String(patientId),
        prescriptionId: prescriptionId || null,
        medicines: saleLines,
        totalAmount,
        paymentStatus: paymentStatus || 'Paid',
        saleDate: new Date().toISOString(),
      });

      if (prescriptionId) {
        await repo.updateById('prescriptions', String(prescriptionId), { dispensed: true });
      }

      await recordAuditLog({
        req,
        action: 'PHARMACY_DISPENSE_SALE',
        module: 'Pharmacy',
        recordId: sale.saleId,
        details: `Dispensed ${saleLines.length} medicine line(s), total ₹${totalAmount}`,
      });

      res.status(201).json({ data: sale });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// LABORATORY ROUTES (/api/laboratory/*)
// ==========================================
router.get(
  '/laboratory/tests',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Laboratory Technician', 'Doctor', 'Nurse', 'Patient'),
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
      }
      if (req.query.status && req.query.status !== 'All') filter.testStatus = String(req.query.status);
      if (req.query.category && req.query.category !== 'All') filter.testCategory = String(req.query.category);

      const [tests, reports, patients, doctors] = await Promise.all([
        repo.find('laboratory_tests', filter, { sort: { orderedDate: -1 } }),
        repo.find('laboratory_reports'),
        repo.find('patients'),
        repo.find('doctors'),
      ]);

      const patMap = Object.fromEntries(patients.map((p) => [p._id, p]));
      const docMap = Object.fromEntries(doctors.map((d) => [d._id, d]));
      const repByTest = Object.fromEntries(reports.map((r) => [String(r.testId), r]));

      const q = req.query.search ? String(req.query.search).toLowerCase() : '';
      const enriched = tests
        .map((t) => ({
          ...t,
          patientName: patMap[t.patientId]?.fullName || 'Patient',
          patientCode: patMap[t.patientId]?.patientId || '',
          doctorName: docMap[t.doctorId]?.fullName || 'Doctor',
          report: repByTest[String(t._id)] || null,
        }))
        .filter(
          (t) =>
            !q ||
            t.testId.toLowerCase().includes(q) ||
            t.testName.toLowerCase().includes(q) ||
            t.patientName.toLowerCase().includes(q)
        );

      res.json({ data: enriched });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/laboratory/tests',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Doctor', 'Laboratory Technician'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { patientId, doctorId, testName, testCategory, price } = req.body;
      if (!patientId || !doctorId || !testName || !LAB_TEST_CATEGORIES.includes(testCategory)) {
        res.status(400).json({ error: 'Patient, doctor, test name, and valid test category are required.' });
        return;
      }

      const count = await repo.count('laboratory_tests');
      const created = await repo.create('laboratory_tests', {
        testId: generateCode('LAB', count + 1),
        patientId: String(patientId),
        doctorId: String(doctorId),
        testName: String(testName),
        testCategory,
        price: Number(price) || 500,
        testStatus: 'Ordered',
        orderedDate: new Date().toISOString(),
      });

      await createNotification({
        targetRoles: ['Laboratory Technician', 'Hospital Admin'],
        title: 'New Laboratory Order',
        message: `${created.testName} (${created.testId}) ordered.`,
        notificationType: 'System',
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/laboratory/tests/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Laboratory Technician', 'Doctor'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const updates: Record<string, any> = {};
      if (req.body.testStatus && LAB_TEST_STATUSES.includes(req.body.testStatus)) {
        updates.testStatus = req.body.testStatus;
        if (req.body.testStatus === 'Sample Collected') {
          updates.sampleCollectedAt = new Date().toISOString();
          updates.sampleCollectedBy = req.user!.name;
        }
      }
      if (req.body.price !== undefined) updates.price = Number(req.body.price);

      const updated = await repo.updateById('laboratory_tests', String(req.params.id), updates);
      if (!updated) {
        res.status(404).json({ error: 'Laboratory test not found.' });
        return;
      }
      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/laboratory/reports',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Laboratory Technician', 'Doctor'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { testId, result, referenceRange, interpretation, reportFile, approveNow } = req.body;
      if (!testId || !result) {
        res.status(400).json({ error: 'Test ID and result findings are required.' });
        return;
      }

      const test = await repo.findById('laboratory_tests', String(testId));
      if (!test) {
        res.status(404).json({ error: 'Laboratory test order not found.' });
        return;
      }

      const existingReport = await repo.findOne('laboratory_reports', { testId: test._id });
      const canApprove = ['Super Admin', 'Hospital Admin', 'Doctor', 'Laboratory Technician'].includes(req.user!.role);
      const isApproved = Boolean(approveNow && canApprove);

      let report: any;
      if (existingReport) {
        report = await repo.updateById('laboratory_reports', existingReport._id, {
          result: String(result),
          referenceRange: referenceRange ? String(referenceRange) : existingReport.referenceRange,
          interpretation: interpretation ? String(interpretation) : existingReport.interpretation,
          reportFile: reportFile !== undefined ? String(reportFile) : existingReport.reportFile,
          isApproved,
          approvedBy: isApproved ? req.user!._id : existingReport.approvedBy,
          approvedByName: isApproved ? req.user!.name : existingReport.approvedByName,
          approvedAt: isApproved ? new Date().toISOString() : existingReport.approvedAt,
        });
      } else {
        const count = await repo.count('laboratory_reports');
        report = await repo.create('laboratory_reports', {
          reportId: generateCode('REP', count + 1),
          testId: test._id,
          patientId: test.patientId,
          result: String(result),
          referenceRange: referenceRange ? String(referenceRange) : '',
          interpretation: interpretation ? String(interpretation) : '',
          reportFile: reportFile ? String(reportFile) : '',
          isApproved,
          approvedBy: isApproved ? req.user!._id : null,
          approvedByName: isApproved ? req.user!.name : '',
          approvedAt: isApproved ? new Date().toISOString() : null,
          reportDate: new Date().toISOString(),
        });
      }

      await repo.updateById('laboratory_tests', test._id, {
        testStatus: isApproved ? 'Approved' : 'Completed',
      });

      if (isApproved) {
        const patient = await repo.findById('patients', test.patientId);
        await createNotification({
          userId: patient?.userId || null,
          targetRoles: ['Doctor', 'Patient', 'Hospital Admin'],
          title: 'Laboratory Report Approved',
          message: `Report ${report.reportId} for ${test.testName} has been approved and published.`,
          notificationType: 'Laboratory Report Completed',
        });
      }

      await recordAuditLog({
        req,
        action: isApproved ? 'APPROVE_LAB_REPORT' : 'SUBMIT_LAB_REPORT',
        module: 'Laboratory',
        recordId: report.reportId,
        details: `${isApproved ? 'Approved' : 'Saved'} lab report for ${test.testName}`,
      });

      res.status(201).json({ data: report });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// BILLING & PAYMENTS (/api/invoices & /api/payments)
// ==========================================
router.get(
  '/invoices',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist', 'Patient'),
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
      }
      if (req.query.status && req.query.status !== 'All') filter.paymentStatus = String(req.query.status);

      const [invoices, patients, payments] = await Promise.all([
        repo.find('invoices', filter, { sort: { invoiceDate: -1 } }),
        repo.find('patients'),
        repo.find('payments'),
      ]);

      const patMap = Object.fromEntries(patients.map((p) => [p._id, p]));
      const q = req.query.search ? String(req.query.search).toLowerCase() : '';

      const enriched = invoices
        .map((inv) => ({
          ...inv,
          patientName: patMap[inv.patientId]?.fullName || 'Patient',
          patientCode: patMap[inv.patientId]?.patientId || '',
          patientPhone: patMap[inv.patientId]?.phone || '',
          patientAddress: patMap[inv.patientId]?.address || '',
          payments: payments.filter((p) => String(p.invoiceId) === String(inv._id)),
        }))
        .filter(
          (inv) =>
            !q ||
            inv.invoiceId.toLowerCase().includes(q) ||
            inv.patientName.toLowerCase().includes(q) ||
            inv.patientCode.toLowerCase().includes(q)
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

router.get(
  '/invoices/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist', 'Patient'),
  async (req: AuthenticatedRequest, res, next) => {
  try {
    const inv = await repo.findById('invoices', String(req.params.id));
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    if (req.user!.role === 'Patient') {
      const self = await repo.findOne('patients', { userId: req.user!._id });
      if (!self || String(inv.patientId) !== String(self._id)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
    }
    const [patient, payments, settings] = await Promise.all([
      repo.findById('patients', inv.patientId),
      repo.find('payments', { invoiceId: inv._id }),
      ensureHospitalSettings(),
    ]);
    res.json({ data: { ...inv, patient, payments, hospital: settings } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/invoices',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { patientId, admissionId, items, discount = 0, taxRate } = req.body;
      if (!patientId || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Patient and at least one itemized charge are required.' });
        return;
      }

      const settings = await ensureHospitalSettings();
      const effectiveTaxRate = taxRate !== undefined ? Number(taxRate) : Number(settings.taxRate || 5);

      const normalizedItems = items.map((it: any) => {
        const qty = Math.max(1, Number(it.quantity) || 1);
        const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
        return {
          category: it.category || 'Other Hospital Charges',
          description: String(it.description || 'Hospital Charge'),
          quantity: qty,
          unitPrice,
          amount: qty * unitPrice,
        };
      });

      const subtotal = normalizedItems.reduce((s: number, it: any) => s + it.amount, 0);
      const safeDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
      const taxable = Math.max(0, subtotal - safeDiscount);
      const tax = Math.round(((taxable * effectiveTaxRate) / 100) * 100) / 100;
      const totalAmount = Math.round((taxable + tax) * 100) / 100;

      const count = await repo.count('invoices');
      const created = await repo.create('invoices', {
        invoiceId: generateCode('INV', count + 1),
        patientId: String(patientId),
        admissionId: admissionId || null,
        items: normalizedItems,
        subtotal,
        discount: safeDiscount,
        taxRate: effectiveTaxRate,
        tax,
        totalAmount,
        paidAmount: 0,
        balanceAmount: totalAmount,
        paymentStatus: 'Pending',
        invoiceDate: new Date().toISOString(),
      });

      await recordAuditLog({
        req,
        action: 'CREATE_INVOICE',
        module: 'Billing',
        recordId: created.invoiceId,
        details: `Generated invoice ${created.invoiceId} for ₹${totalAmount}`,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/payments',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Accountant', 'Receptionist'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { invoiceId, amount, paymentMethod, transactionReference, notes, isRefund } = req.body;
      if (!invoiceId || !amount || !PAYMENT_METHODS.includes(paymentMethod)) {
        res.status(400).json({ error: 'Invoice, positive amount, and valid payment method are required.' });
        return;
      }

      const invoice = await repo.findById('invoices', String(invoiceId));
      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      const payAmt = Number(amount);
      if (isNaN(payAmt) || payAmt <= 0) {
        res.status(400).json({ error: 'Amount must be greater than zero.' });
        return;
      }

      let nextPaid = Number(invoice.paidAmount) || 0;
      let nextStatus = invoice.paymentStatus;

      if (isRefund) {
        if (payAmt > nextPaid) {
          res.status(400).json({ error: 'Refund amount cannot exceed total paid amount.' });
          return;
        }
        nextPaid = Math.round((nextPaid - payAmt) * 100) / 100;
        nextStatus = nextPaid === 0 ? 'Refunded' : 'Partially Paid';
      } else {
        if (payAmt > Number(invoice.balanceAmount) + 0.01) {
          res.status(400).json({ error: `Payment exceeds outstanding balance (₹${invoice.balanceAmount}).` });
          return;
        }
        nextPaid = Math.round((nextPaid + payAmt) * 100) / 100;
        nextStatus = nextPaid >= Number(invoice.totalAmount) ? 'Paid' : 'Partially Paid';
      }

      const nextBalance = Math.max(0, Math.round((Number(invoice.totalAmount) - nextPaid) * 100) / 100);

      const count = await repo.count('payments');
      const payment = await repo.create('payments', {
        paymentId: generateCode(isRefund ? 'REF' : 'PAY', count + 1),
        invoiceId: invoice._id,
        patientId: invoice.patientId,
        amount: payAmt,
        paymentMethod,
        transactionReference: transactionReference ? String(transactionReference) : '',
        paymentStatus: isRefund ? 'Refunded' : nextStatus,
        notes: notes ? String(notes) : '',
        paymentDate: new Date().toISOString(),
      });

      const updatedInvoice = await repo.updateById('invoices', invoice._id, {
        paidAmount: nextPaid,
        balanceAmount: nextBalance,
        paymentStatus: nextStatus,
      });

      await createNotification({
        targetRoles: ['Super Admin', 'Hospital Admin', 'Accountant'],
        title: isRefund ? 'Refund Processed' : 'Payment Recorded',
        message: `${isRefund ? 'Refund' : 'Payment'} of ₹${payAmt} (${paymentMethod}) logged against ${invoice.invoiceId}.`,
        notificationType: 'Payment Received',
      });

      await recordAuditLog({
        req,
        action: isRefund ? 'REFUND_PAYMENT' : 'RECORD_PAYMENT',
        module: 'Billing',
        recordId: payment.paymentId,
        details: `${isRefund ? 'Refunded' : 'Recorded'} ₹${payAmt} via ${paymentMethod} for ${invoice.invoiceId}`,
      });

      res.status(201).json({ data: { payment, invoice: updatedInvoice } });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// STAFF & ATTENDANCE (/api/staff & /api/attendance)
// ==========================================
router.get(
  '/staff',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Accountant', 'Doctor', 'Nurse', 'Receptionist'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const canViewSalary = ['Super Admin', 'Hospital Admin', 'Accountant'].includes(req.user!.role);
      const [staff, departments, attendance] = await Promise.all([
        repo.find('staff', {}, { sort: { createdAt: -1 } }),
        repo.find('departments'),
        repo.find('attendance', { attendanceDate: new Date().toISOString().slice(0, 10) }),
      ]);

      const deptMap = Object.fromEntries(departments.map((d) => [d._id, d]));
      const attMap = Object.fromEntries(attendance.map((a) => [String(a.employeeId), a]));

      const q = req.query.search ? String(req.query.search).toLowerCase() : '';
      const cat = req.query.category ? String(req.query.category) : 'All';

      const enriched = staff
        .map((s) => {
          const base: Record<string, any> = {
            ...s,
            departmentName: deptMap[s.departmentId]?.departmentName || 'Administration',
            todayAttendance: attMap[String(s._id)] || null,
          };
          if (!canViewSalary) {
            delete base.salary;
          }
          return base;
        })
        .filter((s) => {
          if (cat !== 'All' && s.category !== cat) return false;
          if (!q) return true;
          return (
            s.fullName.toLowerCase().includes(q) ||
            s.employeeId.toLowerCase().includes(q) ||
            s.designation.toLowerCase().includes(q)
          );
        });

      res.json({ data: enriched, canViewSalary });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/staff',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { fullName, category, designation, departmentId, phone, email, salary, shift, profileImage } = req.body;
      if (!fullName || !STAFF_CATEGORIES.includes(category) || !designation || !phone || !email) {
        res.status(400).json({ error: 'Required employee fields are missing.' });
        return;
      }

      const count = await repo.count('staff');
      const created = await repo.create('staff', {
        employeeId: `EMP-2026-${String(count + 1).padStart(3, '0')}`,
        fullName: String(fullName),
        category,
        designation: String(designation),
        departmentId: departmentId || null,
        phone: String(phone),
        email: String(email).toLowerCase(),
        joiningDate: new Date().toISOString(),
        salary: Math.max(0, Number(salary) || 0),
        shift: shift || 'Morning',
        isAvailable: true,
        employmentStatus: 'Active',
        profileImage: profileImage || '',
      });

      await recordAuditLog({
        req,
        action: 'CREATE_STAFF',
        module: 'Staff',
        recordId: created.employeeId,
        details: `Added employee ${created.fullName} (${created.designation})`,
      });

      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/staff/:id',
  protect,
  authorize('Super Admin', 'Hospital Admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const allowed = [
        'fullName',
        'category',
        'designation',
        'departmentId',
        'phone',
        'email',
        'salary',
        'shift',
        'isAvailable',
        'employmentStatus',
        'profileImage',
      ];
      const updates: Record<string, any> = {};
      for (const k of allowed) {
        if (req.body[k] !== undefined) updates[k] = req.body[k];
      }
      const updated = await repo.updateById('staff', String(req.params.id), updates);
      if (!updated) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      await recordAuditLog({
        req,
        action: 'UPDATE_STAFF',
        module: 'Staff',
        recordId: updated.employeeId,
        details: `Updated staff record ${updated.employeeId}`,
      });
      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/attendance',
  protect,
  authorize('Super Admin', 'Hospital Admin', 'Receptionist'),
  async (req, res, next) => {
    try {
      const { employeeId, attendanceDate, checkIn, checkOut, attendanceStatus } = req.body;
      if (!employeeId || !attendanceDate) {
        res.status(400).json({ error: 'Employee ID and attendance date are required.' });
        return;
      }
      const existing = await repo.findOne('attendance', {
        employeeId: String(employeeId),
        attendanceDate: String(attendanceDate),
      });
      if (existing) {
        const updated = await repo.updateById('attendance', existing._id, {
          checkIn: checkIn ?? existing.checkIn,
          checkOut: checkOut ?? existing.checkOut,
          attendanceStatus: attendanceStatus || existing.attendanceStatus,
        });
        res.json({ data: updated });
        return;
      }
      const created = await repo.create('attendance', {
        employeeId: String(employeeId),
        attendanceDate: String(attendanceDate),
        checkIn: checkIn || '09:00',
        checkOut: checkOut || '',
        attendanceStatus: attendanceStatus || 'Present',
      });
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// SECURE FILE UPLOADS (/api/uploads)
// ==========================================
router.post('/uploads', protect, secureUpload.single('file'), async (req: AuthenticatedRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No valid file uploaded.' });
    return;
  }
  await recordAuditLog({
    req,
    action: 'UPLOAD_FILE',
    module: 'Files',
    recordId: req.file.filename,
    details: `Uploaded ${req.file.mimetype} (${req.file.size} bytes)`,
  });
  res.status(201).json({
    fileUrl: `/api/uploads/${req.file.filename}`,
    filename: req.file.filename,
    mimeType: req.file.mimetype,
    size: req.file.size,
  });
});

router.get('/uploads/:filename', (req, res) => {
  const filename = String(req.params.filename);
  const safePath = resolveSafeUploadPath(filename);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }

  const ext = path.extname(safePath).toLowerCase();
  // Medical documents (PDF reports) require a verified Bearer token or active HttpOnly session cookie
  if (ext === '.pdf') {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const cookieToken = req.cookies?.hms_refresh;
    const token = bearerToken || cookieToken;
    if (!token) {
      res.status(401).json({ error: 'Authentication required to access medical documents.' });
      return;
    }
    try {
      jwt.verify(token, getJwtSecret());
    } catch {
      res.status(401).json({ error: 'Session expired. Please sign in to view this document.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.sendFile(safePath);
});

export default router;
