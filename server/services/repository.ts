import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Model } from 'mongoose';
import { isMongoConnected, newObjectId } from '../config/db.js';
import {
  UserModel,
  PatientModel,
  DoctorModel,
  DepartmentModel,
  AppointmentModel,
  ConsultationModel,
  PrescriptionModel,
  AdmissionModel,
  WardModel,
  RoomModel,
  BedModel,
  MedicineModel,
  MedicineBatchModel,
  PharmacySaleModel,
  LaboratoryTestModel,
  LaboratoryReportModel,
  InvoiceModel,
  PaymentModel,
  StaffModel,
  AttendanceModel,
  NotificationModel,
  AuditLogModel,
  HospitalSettingModel,
} from '../models/index.js';

export type CollectionName =
  | 'users'
  | 'patients'
  | 'doctors'
  | 'departments'
  | 'appointments'
  | 'consultations'
  | 'prescriptions'
  | 'admissions'
  | 'wards'
  | 'rooms'
  | 'beds'
  | 'medicines'
  | 'medicine_batches'
  | 'pharmacy_sales'
  | 'laboratory_tests'
  | 'laboratory_reports'
  | 'invoices'
  | 'payments'
  | 'staff'
  | 'attendance'
  | 'notifications'
  | 'audit_logs'
  | 'hospital_settings';

const MODELS: Record<CollectionName, Model<any>> = {
  users: UserModel,
  patients: PatientModel,
  doctors: DoctorModel,
  departments: DepartmentModel,
  appointments: AppointmentModel,
  consultations: ConsultationModel,
  prescriptions: PrescriptionModel,
  admissions: AdmissionModel,
  wards: WardModel,
  rooms: RoomModel,
  beds: BedModel,
  medicines: MedicineModel,
  medicine_batches: MedicineBatchModel,
  pharmacy_sales: PharmacySaleModel,
  laboratory_tests: LaboratoryTestModel,
  laboratory_reports: LaboratoryReportModel,
  invoices: InvoiceModel,
  payments: PaymentModel,
  staff: StaffModel,
  attendance: AttendanceModel,
  notifications: NotificationModel,
  audit_logs: AuditLogModel,
  hospital_settings: HospitalSettingModel,
};

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'medicare-hms-data')
  : path.resolve(process.cwd(), 'server', 'data');
const DATA_FILE = path.join(DATA_DIR, 'medicare-hms-store.json');

type LocalStoreData = Record<CollectionName, Record<string, any>[]>;

let localCache: LocalStoreData | null = null;

function createEmptyStore(): LocalStoreData {
  return {
    users: [],
    patients: [],
    doctors: [],
    departments: [],
    appointments: [],
    consultations: [],
    prescriptions: [],
    admissions: [],
    wards: [],
    rooms: [],
    beds: [],
    medicines: [],
    medicine_batches: [],
    pharmacy_sales: [],
    laboratory_tests: [],
    laboratory_reports: [],
    invoices: [],
    payments: [],
    staff: [],
    attendance: [],
    notifications: [],
    audit_logs: [],
    hospital_settings: [],
  };
}

function loadLocalStore(): LocalStoreData {
  if (localCache) return localCache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      localCache = { ...createEmptyStore(), ...parsed };
      return localCache!;
    }
  } catch (err) {
    console.warn('[MediCare HMS] Could not read local store, starting fresh:', (err as Error).message);
  }
  localCache = createEmptyStore();
  return localCache;
}

function saveLocalStore(): void {
  if (!localCache) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(localCache, null, 2), 'utf-8');
  } catch (err) {
    console.error('[MediCare HMS] Failed to persist local store:', (err as Error).message);
  }
}

function normalizeDoc(doc: any): any {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  if (plain._id !== undefined) {
    plain._id = String(plain._id);
  }
  for (const key of Object.keys(plain)) {
    const val = plain[key];
    if (val && typeof val === 'object' && val._bsontype === 'ObjectId') {
      plain[key] = String(val);
    } else if (Array.isArray(val)) {
      plain[key] = val.map((item) =>
        item && typeof item === 'object' && item._bsontype === 'ObjectId' ? String(item) : item
      );
    }
  }
  return plain;
}

function getNestedValue(obj: any, field: string): any {
  return field.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
}

function matchesFilter(doc: any, filter: Record<string, any>): boolean {
  for (const [key, condition] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(condition)) {
      if (!condition.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (key === '$and' && Array.isArray(condition)) {
      if (!condition.every((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const value = getNestedValue(doc, key);
    if (condition instanceof RegExp) {
      if (!condition.test(String(value ?? ''))) return false;
      continue;
    }
    if (condition && typeof condition === 'object' && !Array.isArray(condition) && !(condition instanceof Date)) {
      const ops = condition as Record<string, any>;
      if ('$regex' in ops) {
        const flags = ops.$options || '';
        const re = ops.$regex instanceof RegExp ? ops.$regex : new RegExp(ops.$regex, flags);
        if (!re.test(String(value ?? ''))) return false;
      }
      if ('$in' in ops && Array.isArray(ops.$in)) {
        const arrVal = Array.isArray(value) ? value.map(String) : [String(value)];
        const targets = ops.$in.map(String);
        if (!arrVal.some((v) => targets.includes(v))) return false;
      }
      if ('$nin' in ops && Array.isArray(ops.$nin)) {
        const targets = ops.$nin.map(String);
        if (targets.includes(String(value))) return false;
      }
      if ('$ne' in ops) {
        if (String(value) === String(ops.$ne)) return false;
      }
      if ('$gte' in ops) {
        const vComp = value instanceof Date ? value.getTime() : typeof ops.$gte === 'string' && !isNaN(Date.parse(ops.$gte)) && typeof value === 'string' && value.length > 10 ? Date.parse(value) : value;
        const tComp = ops.$gte instanceof Date ? ops.$gte.getTime() : typeof ops.$gte === 'string' && !isNaN(Date.parse(ops.$gte)) && typeof value === 'string' && value.length > 10 ? Date.parse(ops.$gte) : ops.$gte;
        if (vComp == null || vComp < tComp) return false;
      }
      if ('$lte' in ops) {
        const vComp = value instanceof Date ? value.getTime() : typeof ops.$lte === 'string' && !isNaN(Date.parse(ops.$lte)) && typeof value === 'string' && value.length > 10 ? Date.parse(value) : value;
        const tComp = ops.$lte instanceof Date ? ops.$lte.getTime() : typeof ops.$lte === 'string' && !isNaN(Date.parse(ops.$lte)) && typeof value === 'string' && value.length > 10 ? Date.parse(ops.$lte) : ops.$lte;
        if (vComp == null || vComp > tComp) return false;
      }
      if ('$gt' in ops) {
        if (value == null || value <= ops.$gt) return false;
      }
      if ('$lt' in ops) {
        if (value == null || value >= ops.$lt) return false;
      }
      continue;
    }
    if (Array.isArray(value)) {
      if (!value.map(String).includes(String(condition))) return false;
    } else if (String(value) !== String(condition)) {
      return false;
    }
  }
  return true;
}

function sortDocs(docs: any[], sort?: Record<string, 1 | -1>): any[] {
  if (!sort) return docs;
  const entries = Object.entries(sort);
  return [...docs].sort((a, b) => {
    for (const [field, dir] of entries) {
      const av = getNestedValue(a, field) ?? '';
      const bv = getNestedValue(b, field) ?? '';
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
    }
    return 0;
  });
}

export interface FindOptions {
  sort?: Record<string, 1 | -1>;
  skip?: number;
  limit?: number;
  projection?: string | Record<string, 0 | 1>;
}

// Short-lived per-collection read cache with automatic write invalidation
// Keeps MongoDB Atlas latency under ~10ms on rapid page transitions and AI snapshots
const READ_CACHE_TTL_MS = 15_000;
const UNCACHEABLE_COLLECTIONS = new Set<CollectionName>(['users']);
const readCache = new Map<string, { value: any; expiresAt: number }>();
const inflightReads = new Map<string, Promise<any>>();

function makeReadKey(op: string, collection: CollectionName, payload: any): string {
  return `${collection}::${op}::${JSON.stringify(payload)}`;
}

export function invalidateCollectionCache(collection: CollectionName): void {
  const prefix = `${collection}::`;
  for (const key of readCache.keys()) {
    if (key.startsWith(prefix)) {
      readCache.delete(key);
    }
  }
}

async function cachedRead<T>(
  collection: CollectionName,
  op: string,
  payload: any,
  loader: () => Promise<T>
): Promise<T> {
  if (UNCACHEABLE_COLLECTIONS.has(collection) || !isMongoConnected()) {
    return loader();
  }
  const key = makeReadKey(op, collection, payload);
  const hit = readCache.get(key);
  if (hit && Date.now() < hit.expiresAt) {
    return hit.value as T;
  }
  const inflight = inflightReads.get(key);
  if (inflight) {
    return inflight as Promise<T>;
  }
  const req = loader()
    .then((result) => {
      if (readCache.size > 400) {
        readCache.clear();
      }
      readCache.set(key, { value: result, expiresAt: Date.now() + READ_CACHE_TTL_MS });
      return result;
    })
    .finally(() => {
      if (inflightReads.get(key) === req) {
        inflightReads.delete(key);
      }
    });
  inflightReads.set(key, req);
  return req;
}

export const repo = {
  async find(collection: CollectionName, filter: Record<string, any> = {}, options: FindOptions = {}): Promise<any[]> {
    if (isMongoConnected()) {
      return cachedRead(collection, 'find', { filter, options }, async () => {
        let query = MODELS[collection].find(filter);
        if (options.projection) query = query.select(options.projection);
        if (options.sort) query = query.sort(options.sort);
        if (options.skip) query = query.skip(options.skip);
        if (options.limit) query = query.limit(options.limit);
        const docs = await query.lean().exec();
        return docs.map(normalizeDoc);
      });
    }
    const store = loadLocalStore();
    let docs = store[collection].filter((d) => matchesFilter(d, filter));
    docs = sortDocs(docs, options.sort);
    if (options.skip) docs = docs.slice(options.skip);
    if (options.limit) docs = docs.slice(0, options.limit);
    return docs.map((d) => structuredClone(d));
  },

  async count(collection: CollectionName, filter: Record<string, any> = {}): Promise<number> {
    if (isMongoConnected()) {
      return cachedRead(collection, 'count', { filter }, () => MODELS[collection].countDocuments(filter).exec());
    }
    const store = loadLocalStore();
    return store[collection].filter((d) => matchesFilter(d, filter)).length;
  },

  async findOne(collection: CollectionName, filter: Record<string, any>): Promise<any | null> {
    if (isMongoConnected()) {
      return cachedRead(collection, 'findOne', { filter }, async () => {
        const doc = await MODELS[collection].findOne(filter).lean().exec();
        return normalizeDoc(doc);
      });
    }
    const store = loadLocalStore();
    const found = store[collection].find((d) => matchesFilter(d, filter));
    return found ? structuredClone(found) : null;
  },

  async findById(collection: CollectionName, id: string): Promise<any | null> {
    if (!id) return null;
    if (isMongoConnected()) {
      return cachedRead(collection, 'findById', { id }, async () => {
        try {
          const doc = await MODELS[collection].findById(id).lean().exec();
          return normalizeDoc(doc);
        } catch {
          return null;
        }
      });
    }
    const store = loadLocalStore();
    const found = store[collection].find((d) => String(d._id) === String(id));
    return found ? structuredClone(found) : null;
  },

  async create(collection: CollectionName, payload: Record<string, any>): Promise<any> {
    invalidateCollectionCache(collection);
    if (isMongoConnected()) {
      const created = await MODELS[collection].create(payload);
      return normalizeDoc(created);
    }
    const store = loadLocalStore();
    const now = new Date().toISOString();
    const doc = {
      _id: payload._id ? String(payload._id) : newObjectId(),
      hospitalId: payload.hospitalId || 'HOSP-001',
      ...structuredClone(payload),
      createdAt: payload.createdAt || now,
      updatedAt: now,
    };
    store[collection].push(doc);
    saveLocalStore();
    return structuredClone(doc);
  },

  async updateById(collection: CollectionName, id: string, updates: Record<string, any>): Promise<any | null> {
    if (!id) return null;
    invalidateCollectionCache(collection);
    if (isMongoConnected()) {
      try {
        const updated = await MODELS[collection]
          .findByIdAndUpdate(id, updates, { new: true, runValidators: true })
          .lean()
          .exec();
        return normalizeDoc(updated);
      } catch {
        return null;
      }
    }
    const store = loadLocalStore();
    const idx = store[collection].findIndex((d) => String(d._id) === String(id));
    if (idx === -1) return null;
    const current = store[collection][idx];
    const next = { ...current };
    for (const [k, v] of Object.entries(updates)) {
      if (k === '$push' && v && typeof v === 'object') {
        for (const [arrKey, item] of Object.entries(v)) {
          if (!Array.isArray(next[arrKey])) next[arrKey] = [];
          next[arrKey].push(structuredClone(item));
        }
      } else if (k === '$inc' && v && typeof v === 'object') {
        for (const [numKey, delta] of Object.entries(v)) {
          next[numKey] = (Number(next[numKey]) || 0) + Number(delta);
        }
      } else if (k === '$set' && v && typeof v === 'object') {
        Object.assign(next, structuredClone(v));
      } else if (!k.startsWith('$')) {
        next[k] = structuredClone(v);
      }
    }
    next.updatedAt = new Date().toISOString();
    store[collection][idx] = next;
    saveLocalStore();
    return structuredClone(next);
  },

  async updateMany(
    collection: CollectionName,
    filter: Record<string, any>,
    updates: Record<string, any>
  ): Promise<number> {
    invalidateCollectionCache(collection);
    if (isMongoConnected()) {
      const res = await MODELS[collection].updateMany(filter, updates).exec();
      return res.modifiedCount || 0;
    }
    const store = loadLocalStore();
    let count = 0;
    const now = new Date().toISOString();
    for (let i = 0; i < store[collection].length; i++) {
      if (matchesFilter(store[collection][i], filter)) {
        const next = { ...store[collection][i] };
        const patch = updates.$set ? updates.$set : updates;
        for (const [k, v] of Object.entries(patch)) {
          if (!k.startsWith('$')) next[k] = structuredClone(v);
        }
        next.updatedAt = now;
        store[collection][i] = next;
        count++;
      }
    }
    if (count > 0) saveLocalStore();
    return count;
  },

  async deleteById(collection: CollectionName, id: string): Promise<boolean> {
    if (!id) return false;
    invalidateCollectionCache(collection);
    if (isMongoConnected()) {
      try {
        const deleted = await MODELS[collection].findByIdAndDelete(id).exec();
        return Boolean(deleted);
      } catch {
        return false;
      }
    }
    const store = loadLocalStore();
    const before = store[collection].length;
    store[collection] = store[collection].filter((d) => String(d._id) !== String(id));
    if (store[collection].length !== before) {
      saveLocalStore();
      return true;
    }
    return false;
  },

  async getModel(collection: CollectionName): Promise<Model<any>> {
    return MODELS[collection];
  },
};
