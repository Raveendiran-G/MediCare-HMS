import mongoose from 'mongoose';

type MongooseServerlessCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  listenersAttached?: boolean;
};

const globalWithMongoose = globalThis as typeof globalThis & {
  __medicareHmsMongoose?: MongooseServerlessCache;
};

const cached: MongooseServerlessCache =
  globalWithMongoose.__medicareHmsMongoose ||
  (globalWithMongoose.__medicareHmsMongoose = { conn: null, promise: null, listenersAttached: false });

let mongoConnected = false;
let connectionMode: 'mongodb_atlas' | 'local_document_store' = 'local_document_store';
let databaseNotice = '';

function attachConnectionListeners() {
  if (cached.listenersAttached) return;
  cached.listenersAttached = true;

  mongoose.connection.on('connected', () => {
    mongoConnected = true;
    connectionMode = 'mongodb_atlas';
    databaseNotice = '';
  });

  mongoose.connection.on('disconnected', () => {
    mongoConnected = false;
    cached.conn = null;
    cached.promise = null;
  });

  mongoose.connection.on('error', (err) => {
    mongoConnected = false;
    cached.conn = null;
    cached.promise = null;
    databaseNotice = `MongoDB Atlas connection error (${(err as Error)?.message?.split('\n')[0] || 'connection reset'}).`;
  });
}

function safeEncodeCredentialPart(value: string): string {
  try {
    return encodeURIComponent(decodeURIComponent(value));
  } catch {
    return encodeURIComponent(value);
  }
}

function normalizeMongoUri(raw?: string): { uri: string | null; reason?: string } {
  if (!raw) {
    return { uri: null, reason: 'MONGODB_URI is not configured yet.' };
  }

  let cleaned = raw.trim();
  // Strip accidental "MONGODB_URI=" prefix pasted into Secrets
  if (/^MONGODB_URI\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^MONGODB_URI\s*=/i, '').trim();
  }
  // Strip matching surrounding quotes
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (!cleaned) {
    return { uri: null, reason: 'MONGODB_URI is empty.' };
  }

  // Detect unreplaced placeholder values
  if (
    /^MY_/i.test(cleaned) ||
    /<(username|user|password|db_password|cluster)>/i.test(cleaned)
  ) {
    return {
      uri: null,
      reason: 'MONGODB_URI still contains placeholder text (such as <db_password>). Replace placeholders with your actual MongoDB Atlas credentials.',
    };
  }

  const schemeMatch = cleaned.match(/^(mongodb(?:\+srv)?:\/\/)(.*)$/i);
  if (!schemeMatch) {
    return {
      uri: null,
      reason: 'MONGODB_URI must start with mongodb+srv:// or mongodb://.',
    };
  }

  const scheme = schemeMatch[1].toLowerCase();
  const remainder = schemeMatch[2];

  // Separate authority (user:pass@host) from path/query
  const pathIdx = remainder.search(/[/?]/);
  const authority = pathIdx === -1 ? remainder : remainder.slice(0, pathIdx);
  const suffix = pathIdx === -1 ? '' : remainder.slice(pathIdx);

  // Percent-encode special characters in username/password if credentials are present
  const lastAt = authority.lastIndexOf('@');
  if (lastAt !== -1) {
    const userInfo = authority.slice(0, lastAt);
    const hosts = authority.slice(lastAt + 1).trim();
    if (!hosts) {
      return { uri: null, reason: 'MONGODB_URI is missing the MongoDB Atlas cluster hostname.' };
    }
    const firstColon = userInfo.indexOf(':');
    const encodedUserInfo =
      firstColon === -1
        ? safeEncodeCredentialPart(userInfo)
        : `${safeEncodeCredentialPart(userInfo.slice(0, firstColon))}:${safeEncodeCredentialPart(userInfo.slice(firstColon + 1))}`;
    return { uri: `${scheme}${encodedUserInfo}@${hosts}${suffix}` };
  }

  return { uri: `${scheme}${authority.trim()}${suffix}` };
}

export async function connectDatabase(): Promise<void> {
  attachConnectionListeners();

  // Reuse active pooled connection across warm serverless invocations
  if (mongoose.connection.readyState === 1) {
    cached.conn = mongoose;
    mongoConnected = true;
    connectionMode = 'mongodb_atlas';
    databaseNotice = '';
    return;
  }

  const { uri, reason } = normalizeMongoUri(process.env.MONGODB_URI);
  if (!uri) {
    databaseNotice = reason || 'MONGODB_URI is not configured.';
    console.warn(
      `[MediCare HMS] ${databaseNotice} Running with persistent local document store until a valid MongoDB Atlas URI is configured.`
    );
    mongoConnected = false;
    connectionMode = 'local_document_store';
    return;
  }

  try {
    // Only reuse an in-flight promise if Mongoose is actively connecting (readyState === 2).
    // If disconnected (0) or disconnecting (3), discard any stale resolved promise and reconnect cleanly.
    const currentState = Number(mongoose.connection.readyState);
    if (!cached.promise || currentState !== 2) {
      cached.conn = null;
      cached.promise = mongoose.connect(uri, {
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
      });
    }
    cached.conn = await cached.promise;
    const postState = Number(mongoose.connection.readyState);
    if (postState === 1) {
      mongoConnected = true;
      connectionMode = 'mongodb_atlas';
      databaseNotice = '';
      console.log('[MediCare HMS] Connected to MongoDB Atlas via Mongoose ODM.');
    } else {
      cached.promise = null;
      cached.conn = null;
      mongoConnected = false;
      connectionMode = 'local_document_store';
      databaseNotice = `MongoDB Atlas connection did not reach ready state (state=${postState}). Please retry.`;
    }
  } catch (err) {
    cached.promise = null;
    cached.conn = null;
    const msg = (err as Error)?.message || 'Unable to reach MongoDB Atlas';
    databaseNotice = `MongoDB Atlas connection unavailable (${msg.split('\n')[0]}). Verify your MONGODB_URI and Atlas Network Access allowlist.`;
    console.warn(`[MediCare HMS] ${databaseNotice} Using fallback document store.`);
    mongoConnected = false;
    connectionMode = 'local_document_store';
  }
}

export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseMode(): 'mongodb_atlas' | 'local_document_store' {
  return mongoose.connection.readyState === 1 ? 'mongodb_atlas' : 'local_document_store';
}

export function getDatabaseNotice(): string {
  return databaseNotice;
}

export function newObjectId(): string {
  return new mongoose.Types.ObjectId().toHexString();
}

export function isValidObjectId(id: unknown): id is string {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}
