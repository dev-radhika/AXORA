import mongoose from 'mongoose';
import {
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
} from '../../shared/enums.js';

const reportSchema = new mongoose.Schema(
  {
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    targetType: {
      type: String,
      enum: REPORT_TARGET_TYPES,
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
    },
    reason: {
      type: String,
      enum: REPORT_REASONS,
      required: true,
    },
    details: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    snapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    status: {
      type: String,
      enum: REPORT_STATUSES,
      default: 'open',
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    handledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    handledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  }
);

reportSchema.index({ status: 1, createdAt: 1 });
reportSchema.index(
  { reporterId: 1, targetType: 1, targetId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: 'open',
      targetId: { $exists: true },
    },
  }
);

export const Report = mongoose.models.Report || mongoose.model('Report', reportSchema);
