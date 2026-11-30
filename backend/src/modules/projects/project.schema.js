import { z } from 'zod';
import {
  DOMAINS,
  PREFERRED_EXPERIENCES,
  PROJECT_STATUSES,
} from '../../shared/enums.js';

const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character hex ID');

const uniqueSkillIdsSchema = z
  .array(objectIdSchema)
  .min(1, 'Select at least 1 required skill')
  .max(15, 'Select at most 15 required skills')
  .refine((arr) => new Set(arr).size === arr.length, {
    message: 'Required skills must be unique',
  });

export const projectIdParamSchema = z
  .object({
    projectId: objectIdSchema,
  })
  .strict();

export const createProjectSchema = z
  .object({
    title: z.string().trim().min(5, 'Title must be at least 5 characters').max(100, 'Title must be at most 100 characters'),
    description: z
      .string()
      .trim()
      .min(30, 'Description must be at least 30 characters')
      .max(3000, 'Description must be at most 3000 characters'),
    domain: z.enum(DOMAINS),
    requiredSkillIds: uniqueSkillIdsSchema,
    preferredExperience: z.enum(PREFERRED_EXPERIENCES).default('any'),
    hoursPerWeek: z.number().int().min(1).max(80),
    teamSize: z.number().int().min(2).max(10),
  })
  .strict();

export const updateProjectSchema = z
  .object({
    title: z.string().trim().min(5).max(100).optional(),
    description: z.string().trim().min(30).max(3000).optional(),
    domain: z.enum(DOMAINS).optional(),
    requiredSkillIds: uniqueSkillIdsSchema.optional(),
    preferredExperience: z.enum(PREFERRED_EXPERIENCES).optional(),
    hoursPerWeek: z.number().int().min(1).max(80).optional(),
    teamSize: z.number().int().min(2).max(10).optional(),
    isRecruiting: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const projectStatusSchema = z
  .object({
    status: z.enum(PROJECT_STATUSES),
  })
  .strict();

const skillIdQuerySchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  const arr = Array.isArray(val) ? val : String(val).split(',');
  const cleaned = arr.map((s) => String(s).trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : undefined;
}, z.array(objectIdSchema).max(15).optional());

const statusQuerySchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  const arr = Array.isArray(val) ? val : String(val).split(',');
  const cleaned = arr.map((s) => String(s).trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : undefined;
}, z.array(z.enum(PROJECT_STATUSES)).max(4).optional());

export const listProjectsQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    domain: z.enum(DOMAINS).optional(),
    skillId: skillIdQuerySchema,
    status: statusQuerySchema,
    recruiting: z.enum(['true', 'false']).optional(),
    sort: z.enum(['newest', 'oldest']).default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const myProjectsQuerySchema = z
  .object({
    relation: z.enum(['owned', 'member']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
