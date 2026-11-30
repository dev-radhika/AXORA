import mongoose from 'mongoose';
import { NOTIFICATION_TYPES } from '../../shared/enums.js';

const NINETY_DAYS_SECONDS = 90 * 24 * 60 * 60;

const notificationDataSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    entityId: { type: mongoose.Schema.Types.ObjectId },
  },
  { _id: false, strict: 'throw' }
);

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    data: {
      type: notificationDataSchema,
      default: () => ({}),
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  }
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, readAt: 1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: NINETY_DAYS_SECONDS });

export const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
