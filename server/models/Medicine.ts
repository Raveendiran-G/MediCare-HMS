import mongoose, { Schema } from 'mongoose';

const MedicineSchema = new Schema(
  {
    medicineId: { type: String, required: true, unique: true, index: true },
    medicineName: { type: String, required: true, trim: true, index: true },
    genericName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    manufacturer: { type: String, required: true, trim: true },
    supplierName: { type: String, default: '' },
    minimumStock: { type: Number, required: true, min: 0, default: 20 },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
    status: { type: String, enum: ['Active', 'Discontinued'], default: 'Active' },
  },
  { timestamps: true, collection: 'medicines' }
);

export const MedicineModel = mongoose.models.Medicine || mongoose.model('Medicine', MedicineSchema);
