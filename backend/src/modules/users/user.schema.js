import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const patchMeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name must be at most 80 characters'),
  })
  .strict();

export const acceptConsentSchema = z
  .object({
    termsVersion: z.string().trim().min(1, 'Terms version is required').max(32),
    privacyVersion: z.string().trim().min(1, 'Privacy version is required').max(32),
  })
  .strict();

export const userIdParamSchema = z
  .object({
    userId: z.string().regex(objectIdRegex, 'Invalid user ID'),
  })
  .strict();

export const paginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
