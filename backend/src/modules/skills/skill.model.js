import mongoose from 'mongoose';

const skillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    aliases: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) => {
          const normalized = arr.map((a) => a.trim().toLowerCase().replace(/\s+/g, ' '));
          return new Set(normalized).size === normalized.length;
        },
        message: 'Skill aliases must be unique within a skill',
      },
    },
    category: {
      type: String,
      trim: true,
      maxlength: 60,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  }
);

skillSchema.index({ slug: 1 }, { unique: true });
skillSchema.index(
  { aliases: 1 },
  {
    unique: true,
    partialFilterExpression: { 'aliases.0': { $exists: true } },
  }
);

export const Skill = mongoose.models.Skill || mongoose.model('Skill', skillSchema);
