import mongoose from 'mongoose';
import {
  AVAILABILITIES,
  DOMAINS,
  EXPERIENCE_LEVELS,
  GOALS,
  USER_TYPES,
} from '../../shared/enums.js';

function isUniqueArray(arr) {
  if (!Array.isArray(arr)) return true;
  const serialized = arr.map((item) => String(item));
  return new Set(serialized).size === serialized.length;
}

function isValidHttpsLink(val) {
  if (val === undefined || val === null || val === '') return true;
  if (typeof val !== 'string' || val.length > 200) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const linksSchema = new mongoose.Schema(
  {
    github: {
      type: String,
      trim: true,
      maxlength: 200,
      validate: {
        validator: isValidHttpsLink,
        message: 'GitHub link must use https and be at most 200 characters',
      },
    },
    linkedin: {
      type: String,
      trim: true,
      maxlength: 200,
      validate: {
        validator: isValidHttpsLink,
        message: 'LinkedIn link must use https and be at most 200 characters',
      },
    },
    portfolio: {
      type: String,
      trim: true,
      maxlength: 200,
      validate: {
        validator: isValidHttpsLink,
        message: 'Portfolio link must use https and be at most 200 characters',
      },
    },
  },
  { _id: false, strict: 'throw' }
);

const profileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    headline: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    userType: {
      type: String,
      enum: USER_TYPES,
    },
    skillIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Skill' }],
      default: [],
      validate: [
        {
          validator: (arr) => arr.length <= 30,
          message: 'A profile can have at most 30 skills',
        },
        {
          validator: isUniqueArray,
          message: 'Duplicate skills are not allowed',
        },
      ],
    },
    interests: {
      type: [{ type: String, enum: DOMAINS }],
      default: [],
      validate: [
        {
          validator: (arr) => arr.length <= 8,
          message: 'A profile can have at most 8 interests',
        },
        {
          validator: isUniqueArray,
          message: 'Duplicate interests are not allowed',
        },
      ],
    },
    experienceLevel: {
      type: String,
      enum: EXPERIENCE_LEVELS,
    },
    goals: {
      type: [{ type: String, enum: GOALS }],
      default: [],
      validate: [
        {
          validator: (arr) => arr.length <= 6,
          message: 'A profile can have at most 6 goals',
        },
        {
          validator: isUniqueArray,
          message: 'Duplicate goals are not allowed',
        },
      ],
    },
    availability: {
      type: String,
      enum: AVAILABILITIES,
      default: 'available',
    },
    hoursPerWeek: {
      type: Number,
      min: 1,
      max: 80,
      validate: {
        validator: (v) => v === undefined || v === null || Number.isInteger(v),
        message: 'hoursPerWeek must be an integer between 1 and 80',
      },
    },
    links: {
      type: linksSchema,
      default: () => ({}),
    },
    isDiscoverable: {
      type: Boolean,
      default: true,
    },
    isComplete: {
      type: Boolean,
      default: false,
    },
    matchEligible: {
      type: Boolean,
      default: false,
    },
    lastActiveAt: {
      type: Date,
      default: null,
    },
    ratingSum: {
      type: Number,
      default: 0,
      min: 0,
    },
    ratingCount: {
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

profileSchema.virtual('reputationScore').get(function getReputationScore() {
  if (!this.ratingCount) return null;
  return (17.5 + this.ratingSum) / (5 + this.ratingCount);
});

profileSchema.index({ userId: 1 }, { unique: true });
profileSchema.index({ matchEligible: 1, skillIds: 1 });
profileSchema.index({ matchEligible: 1, interests: 1, lastActiveAt: -1 });

export const Profile =
  mongoose.models.Profile || mongoose.model('Profile', profileSchema);
