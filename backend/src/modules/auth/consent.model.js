import mongoose from 'mongoose';

const consentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    termsVersion: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
    privacyVersion: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
    ageConfirmed: {
      type: Boolean,
      required: true,
    },
    acceptedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    strict: 'throw',
  }
);

consentSchema.index({ userId: 1, acceptedAt: -1 });

export const Consent =
  mongoose.models.Consent || mongoose.model('Consent', consentSchema);
