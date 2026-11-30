import { z } from 'zod';
import {
  AVAILABILITIES,
  DOMAINS,
  EXPERIENCE_LEVELS,
  GOALS,
  USER_TYPES,
} from '../../shared/enums.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

function isHttpsUrl(val) {
  if (val === '') return true;
  if (typeof val !== 'string' || val.length > 200) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const optionalHttpsLink = z
  .string()
  .trim()
  .max(200, 'Link must be at most 200 characters')
  .refine(isHttpsUrl, 'Link must use https://')
  .optional();

const linksInputSchema = z
  .object({
    github: optionalHttpsLink,
    linkedin: optionalHttpsLink,
    portfolio: optionalHttpsLink,
  })
  .strict()
  .optional();

function hasNoDuplicates(arr) {
  return new Set(arr).size === arr.length;
}

export const updateProfileSchema = z
  .object({
    headline: z.string().trim().max(120, 'Headline must be at most 120 characters').optional(),
    bio: z.string().trim().max(1000, 'Bio must be at most 1000 characters').optional(),
    userType: z.enum(USER_TYPES).nullable().optional(),
    skillIds: z
      .array(z.string().regex(objectIdRegex, 'Invalid skill ID'))
      .max(30, 'You can choose at most 30 skills')
      .refine(hasNoDuplicates, 'Duplicate skill IDs are not allowed')
      .optional(),
    interests: z
      .array(z.enum(DOMAINS))
      .max(8, 'You can choose at most 8 interests')
      .refine(hasNoDuplicates, 'Duplicate interests are not allowed')
      .optional(),
    experienceLevel: z.enum(EXPERIENCE_LEVELS).nullable().optional(),
    goals: z
      .array(z.enum(GOALS))
      .max(6, 'You can choose at most 6 goals')
      .refine(hasNoDuplicates, 'Duplicate goals are not allowed')
      .optional(),
    availability: z.enum(AVAILABILITIES).optional(),
    hoursPerWeek: z
      .number()
      .int('Weekly hours must be a whole number')
      .min(1, 'Weekly hours must be at least 1')
      .max(80, 'Weekly hours must be at most 80')
      .nullable()
      .optional(),
    links: linksInputSchema,
    isDiscoverable: z.boolean().optional(),
  })
  .strict();
