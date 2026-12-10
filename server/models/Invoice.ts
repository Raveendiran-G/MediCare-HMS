import mongoose, { Schema } from 'mongoose';

export const BILLING_CATEGORIES = [
  'Consultation Charges',
  'Laboratory Charges',
  'Pharmacy Charges',
  'Room Charges',
  'Admission Charges',
  'Procedure Charges',
  'Other Hospital Charges',
] as const;

const InvoiceSchema = new Schema(
  {
    invoiceId: { type: String, required: true, unique: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    admissionId: { type: Schema.Types.ObjectId, ref: 'Admission', default: null },
    items: [
      {
        category: { type: String, enum: BILLING_CATEGORIES, required: true },
        description: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitPrice: { type: Number, required: true, min: 0 },
        amount: { type: Number, required: true, min: 0 },
      },
    ],
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    taxRate: { type: Number, default: 5, min: 0, max: 50 },
    tax: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    balanceAmount: { type: Number, required: true, min: 0 },
    paymentStatus: {
      type: String,
      enum: ['Paid', 'Partially Paid', 'Pending', 'Refunded'],
      default: 'Pending',
      index: true,
    },
    invoiceDate: { type: Date, default: Date.now, index: true },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'invoices' }
);

export const InvoiceModel = mongoose.models.Invoice || mongoose.model('Invoice', InvoiceSchema);
