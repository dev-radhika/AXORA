import { z } from 'zod';

export const searchSkillsQuerySchema = z
  .object({
    q: z.string().trim().max(80).optional().default(''),
    limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  })
  .strict();
