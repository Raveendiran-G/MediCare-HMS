import mongoose, { Schema } from 'mongoose';

export const LAB_TEST_CATEGORIES = [
  'Blood Tests',
  'Urine Tests',
  'X-Ray',
  'ECG',
  'CT Scan',
  'MRI',
  'Ultrasound',
  'Other Diagnostic Tests',
] as const;

export const LAB_TEST_STATUSES = [
  'Ordered',
  'Sample Collected',
  'Processing',
  'Completed',
  'Approved',
] as const;

const LaboratoryTestSchema = new Schema(
  {
    testId: { type: String, required: true, unique: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    testName: { type: String, required: true, trim: true },
    testCategory: { type: String, enum: LAB_TEST_CATEGORIES, required: true },
    price: { type: Number, required: true, min: 0 },
    sampleCollectedAt: { type: Date, default: null },
    sampleCollectedBy: { type: String, default: '' },
    testStatus: { type: String, enum: LAB_TEST_STATUSES, default: 'Ordered', index: true },
    orderedDate: { type: Date, default: Date.now, index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'laboratory_tests' }
);

export const LaboratoryTestModel =
  mongoose.models.LaboratoryTest || mongoose.model('LaboratoryTest', LaboratoryTestSchema);
