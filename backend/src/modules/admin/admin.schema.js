import { z } from 'zod';
import { REPORT_STATUSES } from '../../shared/enums.js';

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

export const reportIdParamSchema = z.object({ reportId: objectIdSchema }).strict();
export const userIdParamSchema = z.object({ userId: objectIdSchema }).strict();
export const skillIdParamSchema = z.object({ skillId: objectIdSchema }).strict();

export const contentParamsSchema = z
  .object({
    type: z.enum(['project', 'message', 'review']),
    id: objectIdSchema,
  })
  .strict();

export const listReportsQuerySchema = z
  .object({
    status: z.enum([...REPORT_STATUSES, 'all']).default('open'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const resolveReportSchema = z
  .object({
    status: z.enum(['resolved', 'dismissed']),
    note: z.string().trim().max(1000).optional().default(''),
  })
  .strict();

export const listUsersQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional().default(''),
    status: z.enum(['active', 'suspended', 'deleted', 'all']).default('all'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const suspendUserSchema = z
  .object({
    reason: z.string().trim().min(3, 'Provide a suspension reason').max(500),
  })
  .strict();

export const moderationNoteSchema = z
  .object({
    reason: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const slugRegex = /^[a-z0-9][a-z0-9.+#-]*$/;

export const listAdminSkillsQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional().default(''),
    includeInactive: z.enum(['true', 'false']).optional().default('true'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export const createSkillSchema = z
  .object({
    name: z.string().trim().min(1, 'Skill name is required').max(60),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(1)
      .max(60)
      .regex(slugRegex, 'Slug may contain lowercase letters, numbers, dots, +, #, or hyphens')
      .optional(),
    category: z.string().trim().min(1, 'Category is required').max(60),
    aliases: z
      .array(z.string().trim().min(1).max(60))
      .max(20)
      .optional()
      .default([]),
  })
  .strict();

export const updateSkillSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    aliases: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.category !== undefined ||
      data.aliases !== undefined ||
      data.isActive !== undefined,
    { message: 'Provide at least one field to update.' }
  );

export const listAuditLogsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(30),
  })
  .strict();
