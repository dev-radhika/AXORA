import mongoose from 'mongoose';
import { ACCOUNT_STATUSES, USER_ROLES } from '../../shared/enums.js';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    googleId: {
      type: String,
      select: false,
      validate: {
        validator: (v) => v === undefined || (typeof v === 'string' && v.trim().length > 0),
        message: 'googleId must be a non-empty string when present',
      },
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'user',
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      default: 'active',
    },
    suspendedReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    failedLoginCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    lastActiveAt: {
      type: Date,
      default: null,
    },
    accessVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { googleId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleId: { $exists: true } },
  }
);
userSchema.index({ accountStatus: 1, createdAt: -1 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
