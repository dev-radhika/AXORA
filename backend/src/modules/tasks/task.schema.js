import { z } from 'zod';
import { TASK_STATUSES } from '../../shared/enums.js';

const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character hex ID');

const deadlineSchema = z
  .string()
  .datetime({ offset: true })
  .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be a valid date'))
  .nullable()
  .optional();

export const projectIdParamSchema = z
  .object({
    projectId: objectIdSchema,
  })
  .strict();

export const taskIdParamSchema = z
  .object({
    taskId: objectIdSchema,
  })
  .strict();

export const createTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(150, 'Title must be at most 150 characters'),
    description: z.string().trim().max(2000, 'Description must be at most 2000 characters').optional(),
    status: z.enum(TASK_STATUSES).default('todo'),
    assigneeId: objectIdSchema.nullable().optional(),
    deadline: deadlineSchema,
  })
  .strict();

export const updateTaskSchema = z
  .object({
    version: z.number().int().min(1),
    title: z.string().trim().min(1).max(150).optional(),
    description: z.string().trim().max(2000).optional(),
    assigneeId: objectIdSchema.nullable().optional(),
    deadline: deadlineSchema,
  })
  .strict();

export const moveTaskSchema = z
  .object({
    version: z.number().int().min(1),
    status: z.enum(TASK_STATUSES),
    beforeTaskId: objectIdSchema.nullable().optional(),
    afterTaskId: objectIdSchema.nullable().optional(),
  })
  .strict();

export const deleteTaskQuerySchema = z
  .object({
    version: z.coerce.number().int().min(1).optional(),
  })
  .strict();
