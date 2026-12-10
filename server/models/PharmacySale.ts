import mongoose, { Schema } from 'mongoose';

const PharmacySaleSchema = new Schema(
  {
    saleId: { type: String, required: true, unique: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    prescriptionId: { type: Schema.Types.ObjectId, ref: 'Prescription', default: null },
    medicines: [
      {
        medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true },
        batchId: { type: Schema.Types.ObjectId, ref: 'MedicineBatch', required: true },
        medicineName: String,
        batchNumber: String,
        quantity: { type: Number, required: true, min: 1 },
        unitPrice: { type: Number, required: true, min: 0 },
        subtotal: { type: Number, required: true, min: 0 },
      },
    ],
    totalAmount: { type: Number, required: true, min: 0 },
    paymentStatus: { type: String, enum: ['Paid', 'Pending', 'Refunded'], default: 'Paid' },
    saleDate: { type: Date, default: Date.now, index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'pharmacy_sales' }
);

export const PharmacySaleModel =
  mongoose.models.PharmacySale || mongoose.model('PharmacySale', PharmacySaleSchema);
