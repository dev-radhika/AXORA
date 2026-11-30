import mongoose from 'mongoose';
import {
  DOMAINS,
  PREFERRED_EXPERIENCES,
  PROJECT_STATUSES,
} from '../../shared/enums.js';

function isUniqueIds(arr) {
  if (!Array.isArray(arr)) return false;
  const ids = arr.map((v) => String(v));
  return new Set(ids).size === ids.length;
}

const projectSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 100,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 30,
      maxlength: 3000,
    },
    domain: {
      type: String,
      enum: DOMAINS,
      required: true,
    },
    requiredSkillIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Skill' }],
      required: true,
      validate: [
        {
          validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 15,
          message: 'A project must require between 1 and 15 skills',
        },
        {
          validator: isUniqueIds,
          message: 'Required skills must be unique',
        },
      ],
    },
    preferredExperience: {
      type: String,
      enum: PREFERRED_EXPERIENCES,
      default: 'any',
    },
    hoursPerWeek: {
      type: Number,
      required: true,
      min: 1,
      max: 80,
      validate: {
        validator: Number.isInteger,
        message: 'hoursPerWeek must be an integer between 1 and 80',
      },
    },
    teamSize: {
      type: Number,
      required: true,
      min: 2,
      max: 10,
      validate: {
        validator: Number.isInteger,
        message: 'teamSize must be an integer between 2 and 10',
      },
    },
    memberCount: {
      type: Number,
      default: 1,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'memberCount must be an integer',
      },
    },
    isRecruiting: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'open',
    },
    membersAtCompletion: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    completedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    isHidden: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  }
);

projectSchema.index({ status: 1, domain: 1, createdAt: -1 });
projectSchema.index({ requiredSkillIds: 1, status: 1 });
projectSchema.index({ ownerId: 1, createdAt: -1 });
projectSchema.index({ title: 'text', description: 'text' });

export const Project =
  mongoose.models.Project || mongoose.model('Project', projectSchema);
