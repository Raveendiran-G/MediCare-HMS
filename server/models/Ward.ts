import mongoose, { Schema } from 'mongoose';

export const WARD_TYPES = [
  'General Ward',
  'ICU',
  'Emergency Ward',
  'Private Room',
  'Semi-Private Room',
  'Pediatric Ward',
  'Maternity Ward',
] as const;

const WardSchema = new Schema(
  {
    wardName: { type: String, required: true, trim: true, unique: true },
    wardType: { type: String, enum: WARD_TYPES, required: true },
    description: { type: String, default: '' },
    dailyCharge: { type: Number, default: 1500, min: 0 },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true, collection: 'wards' }
);

export const WardModel = mongoose.models.Ward || mongoose.model('Ward', WardSchema);
