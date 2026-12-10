import mongoose, { Schema } from 'mongoose';

const AuditLogSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    userName: { type: String, default: 'System' },
    userRole: { type: String, default: '' },
    action: { type: String, required: true },
    module: { type: String, required: true, index: true },
    recordId: { type: String, default: '' },
    details: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now, index: true },
    ipAddress: { type: String, default: '' },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: false, collection: 'audit_logs' }
);

export const AuditLogModel = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
