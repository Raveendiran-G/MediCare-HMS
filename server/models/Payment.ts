import mongoose, { Schema } from 'mongoose';

export const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Debit Card',
  'Credit Card',
  'Online Payment',
] as const;

const PaymentSchema = new Schema(
  {
    paymentId: { type: String, required: true, unique: true, index: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    transactionReference: { type: String, default: '' },
    paymentStatus: {
      type: String,
      enum: ['Paid', 'Partially Paid', 'Pending', 'Refunded'],
      default: 'Paid',
    },
    notes: { type: String, default: '' },
    paymentDate: { type: Date, default: Date.now, index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'payments' }
);

export const PaymentModel = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
