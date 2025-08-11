import { z } from 'zod';

export const createTemplateSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required'),
    images: z.string().nullable().optional(),
  }),
});

export const deleteTemplateSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid template ID'),
  }),
});

export type CreateTemplateInput = z.infer<typeof createTemplateSchema>['body']; 