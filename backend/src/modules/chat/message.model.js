import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
    text: {
      type: String,
      maxlength: 2000,
      required() {
        return this.deletedAt == null;
      },
      validate: {
        validator(val) {
          if (this.deletedAt != null) {
            return val === undefined || val === null;
          }
          return typeof val === 'string' && val.trim().length >= 1 && val.length <= 2000;
        },
        message: 'Message text must be 1 to 2000 characters while active',
      },
    },
    clientMessageId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    isHidden: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    strict: 'throw',
  }
);

messageSchema.index({ projectId: 1, seq: 1 }, { unique: true });
messageSchema.index({ projectId: 1, senderId: 1, clientMessageId: 1 }, { unique: true });

export const Message =
  mongoose.models.Message || mongoose.model('Message', messageSchema);
