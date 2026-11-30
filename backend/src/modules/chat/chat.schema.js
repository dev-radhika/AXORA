import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

export const projectIdParamSchema = z
  .object({
    projectId: objectIdSchema,
  })
  .strict();

export const messageIdParamSchema = z
  .object({
    messageId: objectIdSchema,
  })
  .strict();

export const listMessagesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    beforeSeq: z.coerce.number().int().min(1).optional(),
    afterSeq: z.coerce.number().int().min(0).optional(),
  })
  .strict()
  .refine(
    (data) => !(data.beforeSeq !== undefined && data.afterSeq !== undefined),
    {
      message: 'Provide either beforeSeq or afterSeq, not both.',
      path: ['beforeSeq'],
    }
  );

export const sendMessageSchema = z
  .object({
    text: z
      .string()
      .max(2000, 'Message cannot exceed 2000 characters')
      .refine((v) => v.trim().length >= 1, 'Message text is required'),
    clientMessageId: z
      .string()
      .trim()
      .min(1, 'clientMessageId is required')
      .max(100, 'clientMessageId cannot exceed 100 characters'),
  })
  .strict();
