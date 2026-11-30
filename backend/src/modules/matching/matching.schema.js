import { z } from 'zod';

const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character hex ID');

export const recommendationsParamSchema = z
  .object({
    projectId: objectIdSchema,
  })
  .strict();

export const recommendationsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(20).default(20),
  })
  .strict();
