import { z } from 'zod';
import { MEMBER_STATUSES } from '../../shared/enums.js';

const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character hex ID');

export const projectIdParamSchema = z
  .object({
    projectId: objectIdSchema,
  })
  .strict();

export const membershipIdParamSchema = z
  .object({
    membershipId: objectIdSchema,
  })
  .strict();

export const removeMemberParamSchema = z
  .object({
    projectId: objectIdSchema,
    userId: objectIdSchema,
  })
  .strict();

export const joinRequestBodySchema = z
  .object({
    message: z.string().trim().max(500, 'Message must be at most 500 characters').optional(),
  })
  .strict();

export const invitationBodySchema = z
  .object({
    userId: objectIdSchema,
    message: z.string().trim().max(500, 'Message must be at most 500 characters').optional(),
  })
  .strict();

const memberStatusListSchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  const arr = Array.isArray(val) ? val : String(val).split(',');
  const cleaned = arr.map((s) => String(s).trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : undefined;
}, z.array(z.enum(MEMBER_STATUSES)).max(10).optional());

export const projectRequestsQuerySchema = z
  .object({
    status: memberStatusListSchema,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const myRequestsQuerySchema = z
  .object({
    type: z.enum(['request', 'invite']).optional(),
    status: memberStatusListSchema,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
