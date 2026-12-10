import mongoose, { Schema } from 'mongoose';

const BedSchema = new Schema(
  {
    bedNumber: { type: String, required: true, trim: true, unique: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', required: true, index: true },
    bedStatus: {
      type: String,
      enum: ['Available', 'Occupied', 'Maintenance', 'Inactive'],
      default: 'Available',
      index: true,
    },
    currentAdmissionId: { type: Schema.Types.ObjectId, ref: 'Admission', default: null },
    hospitalId: { type: String, default: 'HOSP-001', index: true },
  },
  { timestamps: true, collection: 'beds' }
);

export const BedModel = mongoose.models.Bed || mongoose.model('Bed', BedSchema);
