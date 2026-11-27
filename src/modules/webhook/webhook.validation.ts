import { z } from 'zod';
import { WEBHOOK_STATUSES } from '../../constants/messages';

export const webhookEventSchema = z.object({
  eventId: z.string().min(1).max(200),
  messageId: z.string().min(1).max(200),
  status: z.enum(WEBHOOK_STATUSES),
  occurredAt: z
    .string()
    .datetime({ offset: true })
    .transform((s) => new Date(s)),
});

export type WebhookEventInput = z.infer<typeof webhookEventSchema>;
