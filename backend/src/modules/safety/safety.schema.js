import { z } from 'zod';
import { REPORT_REASONS, REPORT_TARGET_TYPES } from '../../shared/enums.js';

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

export const userIdParamSchema = z
  .object({
    userId: objectIdSchema,
  })
  .strict();

export const createReportSchema = z
  .object({
    targetType: z.enum(REPORT_TARGET_TYPES),
    targetId: objectIdSchema.optional(),
    reason: z.enum(REPORT_REASONS),
    details: z.string().trim().max(1000).optional().default(''),
  })
  .strict();
