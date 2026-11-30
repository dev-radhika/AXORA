import mongoose from 'mongoose';

const deletionOutboxSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    deletedAt: {
      type: Date,
      required: true,
    },
    sentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  }
);

deletionOutboxSchema.index({ userId: 1 }, { unique: true });
deletionOutboxSchema.index({ sentAt: 1 });

export const DeletionOutbox =
  mongoose.models.DeletionOutbox ||
  mongoose.model('DeletionOutbox', deletionOutboxSchema);
