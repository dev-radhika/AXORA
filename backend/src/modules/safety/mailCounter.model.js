import mongoose from 'mongoose';

const mailCounterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    count: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: false,
    strict: 'throw',
  }
);

export const MailCounter =
  mongoose.models.MailCounter || mongoose.model('MailCounter', mailCounterSchema);
