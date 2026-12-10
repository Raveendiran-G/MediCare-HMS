import mongoose, { Schema } from 'mongoose';

const MedicineBatchSchema = new Schema(
  {
    medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true, index: true },
    batchNumber: { type: String, required: true, trim: true },
    expiryDate: { type: Date, required: true, index: true },
    purchasePrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 0 },
    supplierId: { type: String, default: '' },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'medicine_batches' }
);

MedicineBatchSchema.index({ medicineId: 1, batchNumber: 1 }, { unique: true });

export const MedicineBatchModel =
  mongoose.models.MedicineBatch || mongoose.model('MedicineBatch', MedicineBatchSchema);
