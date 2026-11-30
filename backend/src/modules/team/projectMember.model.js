import mongoose from 'mongoose';
import { MEMBER_STATUSES } from '../../shared/enums.js';

const matchSnapshotSchema = new mongoose.Schema(
  {
    score: { type: Number, min: 0, max: 100 },
    version: { type: String, trim: true, maxlength: 20 },
    engine: { type: String, enum: ['nlp', 'basic'] },
  },
  { _id: false, strict: 'throw' }
);

const historyEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: MEMBER_STATUSES,
      required: true,
    },
    at: {
      type: Date,
      required: true,
    },
    byUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { _id: false, strict: 'throw' }
);

const projectMemberSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['owner', 'member'],
      required: true,
    },
    joinStatus: {
      type: String,
      enum: MEMBER_STATUSES,
      required: true,
    },
    source: {
      type: String,
      enum: ['owner', 'request', 'invite'],
      required: true,
    },
    message: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    matchSnapshot: {
      type: matchSnapshotSchema,
      default: undefined,
    },
    requestedAt: { type: Date, default: null },
    respondedAt: { type: Date, default: null },
    joinedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
    removedAt: { type: Date, default: null },
    history: {
      type: [historyEntrySchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 20,
        message: 'History is capped at the latest 20 entries',
      },
    },
    assignmentVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  }
);

projectMemberSchema.index({ projectId: 1, userId: 1 }, { unique: true });
projectMemberSchema.index({ userId: 1, joinStatus: 1 });
projectMemberSchema.index({ projectId: 1, joinStatus: 1, createdAt: -1 });

export const ProjectMember =
  mongoose.models.ProjectMember ||
  mongoose.model('ProjectMember', projectMemberSchema);
