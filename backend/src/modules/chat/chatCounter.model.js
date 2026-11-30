import mongoose from 'mongoose';

const chatCounterSchema = new mongoose.Schema(
  {
    _id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    lastSeq: {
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

export const ChatCounter =
  mongoose.models.ChatCounter || mongoose.model('ChatCounter', chatCounterSchema);
