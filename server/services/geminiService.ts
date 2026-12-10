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

interface ParsedGeminiError {
  status: number;
  code: string;
  message: string;
  isTransient: boolean;
}

function parseGeminiError(err: any): ParsedGeminiError {
  const rawMsg =
    typeof err?.message === 'string'
      ? err.message
      : typeof err?.error?.message === 'string'
      ? err.error.message
      : '';
  let status = Number(err?.status || err?.statusCode || err?.code || err?.error?.code || 500);
  let code = String(err?.statusText || err?.error?.status || '');
  let message = rawMsg;

  // @google/genai often embeds the upstream JSON payload in err.message (sometimes with a prefix)
  const jsonStart = rawMsg.indexOf('{');
  const jsonEnd = rawMsg.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(rawMsg.slice(jsonStart, jsonEnd + 1));
      const inner = parsed?.error || parsed;
      if (inner?.code) status = Number(inner.code);
      if (inner?.status) code = String(inner.status);
      if (inner?.message) message = String(inner.message);
    } catch {
      // Keep original message if not valid JSON
    }
  }

  const upper = `${code} ${message} ${rawMsg}`.toUpperCase();
  if (upper.includes('API_KEY_INVALID') || upper.includes('API KEY NOT VALID') || status === 401) {
    return {
      status: 401,
      code: 'API_KEY_INVALID',
      message: 'Your Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
      isTransient: false,
    };
  }
  if (upper.includes('PERMISSION_DENIED') || status === 403) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Gemini API access was denied. Please check your GEMINI_API_KEY permissions in Settings > Secrets.',
      isTransient: false,
    };
  }
  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Gemini API rate limit reached. Please wait a moment and try again, or select a billing-enabled key in Settings > Secrets.',
      isTransient: true,
    };
  }
  if (
    status === 503 ||
    status === 500 ||
    status === 504 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED')
  ) {
    return {
      status: 503,
      code: 'UNAVAILABLE',
      message: 'The AI model is temporarily experiencing high demand. Please retry in a few seconds.',
      isTransient: true,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    code: code || 'INTERNAL_ERROR',
    message:
      message && !message.trim().startsWith('{')
        ? message
        : 'Unable to process your AI administrative request right now. Please try again.',
    isTransient: status >= 500,
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  prompt: string
): Promise<{ answer: string; model: string }> {
  const candidates: Array<{ model: string; config: Record<string, any>; maxAttempts: number }> = [
    {
      model: 'gemini-3.5-flash-lite',
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
      },
      maxAttempts: 2,
    },
    {
      model: 'gemini-4-hydrogen',
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
      maxAttempts: 2,
    },
  ];

  let lastParsed: ParsedGeminiError | null = null;

  for (const candidate of candidates) {
    for (let attempt = 1; attempt <= candidate.maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: candidate.model,
          contents: prompt,
          config: candidate.config,
        });
        const text = response.text?.trim();
        if (text) {
          return { answer: text, model: candidate.model };
        }
        throw new Error('Empty response from Gemini API.');
      } catch (err) {
        const parsed = parseGeminiError(err);
        lastParsed = parsed;

        // Do not retry or failover on auth/permission/client errors
        if (!parsed.isTransient) {
          const finalErr: any = new Error(parsed.message);
          finalErr.status = parsed.status;
          throw finalErr;
        }

        if (attempt < candidate.maxAttempts) {
          await delay(700 * attempt);
        }
      }
    }
  }

  const finalErr: any = new Error(
    lastParsed?.message || 'The AI service is temporarily experiencing high demand. Please try again in a few seconds.'
  );
  finalErr.status = lastParsed?.status || 503;
  throw finalErr;
}

export async function askHospitalAdminAssistant(
  question: string,
  history: { role: 'user' | 'model'; text: string }[] = []
): Promise<{ answer: string; model: string }> {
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

  return generateWithRetryAndFallback(ai, prompt);
}
