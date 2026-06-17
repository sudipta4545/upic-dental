import { z } from 'zod'

export const TriggerOutreachSchema = z.object({
  provider_ids: z
    .array(z.string().uuid())
    .min(1)
    .max(10)
    .optional(),
})

export type TriggerOutreachInput = z.infer<typeof TriggerOutreachSchema>
