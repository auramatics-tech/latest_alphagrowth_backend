import { z } from 'zod';

export const attachIdentitySchema = z.object({
  body: z.object({
    campaign_id: z.string().uuid(),
    identity_id: z.string().uuid(),
  }),
});

export const limitIdentitySchema = z.object({
  body: z.object({
    key: z.string().min(1, "key is required"),         // ensures non-empty string
         value: z.number(),
    identity_id: z.string().uuid(),
  }),
});

export const detachIdentitySchema = z.object({
  body: z.object({
    campaign_id: z.string().uuid(),
    identity_id: z.string().uuid(),
  }),
});

export type LimitIdentityInput = z.infer<typeof limitIdentitySchema>['body'];
export type AttachIdentityInput = z.infer<typeof attachIdentitySchema>['body'];
export type DetachIdentityInput = z.infer<typeof detachIdentitySchema>['body'];
