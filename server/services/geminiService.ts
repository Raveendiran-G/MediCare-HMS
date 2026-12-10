import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { repo } from './repository.js';

const SYSTEM_INSTRUCTION = `You are the MediCare HMS Administrative Analytics Assistant.
You help hospital administrators, operations managers, accountants, pharmacists, and clinical leads interpret de-identified hospital operational metrics, revenue trends, appointment workload, bed occupancy, pharmacy inventory alerts, and MediCare HMS workflows.

STRICT SAFETY & CLINICAL GOVERNANCE BOUNDARIES:
1. You must NEVER diagnose patients, prescribe medications, suggest clinical treatment plans as a substitute for a licensed clinician, or claim to modify medical records.
2. If a user asks for a patient diagnosis, prescription, or clinical treatment recommendation, politely decline and advise consulting an authorized physician in MediCare HMS.
3. Base your numerical insights strictly on the de-identified aggregate operational metrics provided in the context.
4. Keep responses structured, concise (under 250 words unless a detailed operational summary is requested), actionable, and formatted cleanly with plain bullet points.`;

async function buildDeidentifiedOperationalContext(): Promise<string> {
  const [patients, doctors, staff, departments, appointments, admissions, beds, wards, medicines, batches, labTests, invoices, payments] =
    await Promise.all([
      repo.find('patients', { isArchived: false }),
      repo.find('doctors'),
      repo.find('staff'),
      repo.find('departments'),
      repo.find('appointments'),
      repo.find('admissions'),
      repo.find('beds'),
      repo.find('wards'),
      repo.find('medicines'),
      repo.find('medicine_batches'),
      repo.find('laboratory_tests'),
      repo.find('invoices'),
      repo.find('payments'),
    ]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const now = Date.now();
  const soonCutoff = now + 45 * 86400000;

  const totalRevenue = payments
    .filter((p) => p.paymentStatus !== 'Refunded')
    .reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const pendingBalance = invoices.reduce((s, i) => s + (Number(i.balanceAmount) || 0), 0);

  const apptStatusCounts: Record<string, number> = {};
  for (const a of appointments) {
    apptStatusCounts[a.status] = (apptStatusCounts[a.status] || 0) + 1;
  }

  const deptMap = Object.fromEntries(departments.map((d) => [d._id, d.departmentName]));
  const deptWorkload: Record<string, number> = {};
  for (const a of appointments) {
    const name = deptMap[a.departmentId] || 'Other';
    deptWorkload[name] = (deptWorkload[name] || 0) + 1;
  }

  let lowStockCount = 0;
  let outOfStockCount = 0;
  for (const m of medicines) {
    const qty = batches
      .filter((b) => String(b.medicineId) === String(m._id))
      .reduce((s, b) => s + (Number(b.quantity) || 0), 0);
    if (qty === 0) outOfStockCount++;
    else if (qty <= Number(m.minimumStock)) lowStockCount++;
  }

  const expiringSoonBatches = batches.filter(
    (b) => Number(b.quantity) > 0 && new Date(b.expiryDate).getTime() <= soonCutoff
  ).length;

  const occupiedBeds = beds.filter((b) => b.bedStatus === 'Occupied').length;
  const availableBeds = beds.filter((b) => b.bedStatus === 'Available').length;
  const occupancyRate = beds.length > 0 ? Math.round((occupiedBeds / beds.length) * 100) : 0;

  const summary = {
    asOfDate: todayStr,
    note: 'Strictly de-identified aggregate operational metrics (no patient PII).',
    totals: {
      activePatients: patients.length,
      doctors: doctors.length,
      staff: staff.length,
      departments: departments.length,
      wards: wards.length,
      totalBeds: beds.length,
      occupiedBeds,
      availableBeds,
      bedOccupancyPercent: occupancyRate,
      activeAdmissions: admissions.filter((a) => a.admissionStatus === 'Admitted').length,
      dischargedAdmissions: admissions.filter((a) => a.admissionStatus === 'Discharged').length,
    },
    appointments: {
      total: appointments.length,
      today: appointments.filter((a) => a.appointmentDate === todayStr).length,
      byStatus: apptStatusCounts,
      byDepartment: deptWorkload,
    },
    financialsINR: {
      totalCollectedRevenue: totalRevenue,
      totalInvoicedAmount: invoices.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0),
      pendingReceivables: pendingBalance,
      invoiceCount: invoices.length,
      pendingInvoices: invoices.filter((i) => i.paymentStatus === 'Pending' || i.paymentStatus === 'Partially Paid').length,
    },
    pharmacy: {
      totalCatalogMedicines: medicines.length,
      lowStockItems: lowStockCount,
      outOfStockItems: outOfStockCount,
      batchesExpiringWithin45Days: expiringSoonBatches,
    },
    laboratory: {
      totalOrders: labTests.length,
      pendingOrders: labTests.filter((t) => t.testStatus !== 'Approved').length,
      approvedReports: labTests.filter((t) => t.testStatus === 'Approved').length,
    },
  };

  return JSON.stringify(summary, null, 2);
}

export async function askHospitalAdminAssistant(
  question: string,
  history: { role: 'user' | 'model'; text: string }[] = []
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err: any = new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to enable the AI Administrative Assistant.'
    );
    err.status = 503;
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const operationalSnapshot = await buildDeidentifiedOperationalContext();
  const recentHistory = history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Administrator' : 'Assistant'}: ${h.text}`)
    .join('\n');

  const prompt = `DE-IDENTIFIED HOSPITAL OPERATIONAL SNAPSHOT:
${operationalSnapshot}

${recentHistory ? `RECENT CONVERSATION:\n${recentHistory}\n\n` : ''}ADMINISTRATOR QUESTION:
${question}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('Gemini API returned an empty response. Please try again.');
  }
  return text;
}
