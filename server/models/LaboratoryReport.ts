import mongoose, { Schema } from 'mongoose';

const LaboratoryReportSchema = new Schema(
  {
    reportId: { type: String, required: true, unique: true, index: true },
    testId: { type: Schema.Types.ObjectId, ref: 'LaboratoryTest', required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    result: { type: String, required: true },
    referenceRange: { type: String, default: '' },
    interpretation: { type: String, default: '' },
    reportFile: { type: String, default: '' },
    isApproved: { type: Boolean, default: false },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, default: '' },
    approvedAt: { type: Date, default: null },
    reportDate: { type: Date, default: Date.now, index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'laboratory_reports' }
);

export const LaboratoryReportModel =
  mongoose.models.LaboratoryReport || mongoose.model('LaboratoryReport', LaboratoryReportSchema);
