import { z } from 'zod';
import { E164_LIKE } from '../../constants/messages';

export const createMessageSchema = z.object({
  tenantId: z.string().min(1).max(100),
  conversationId: z.string().min(1).max(100),
  to: z.string().regex(E164_LIKE, 'to must be a phone number in E.164-ish format'),
  text: z.string().min(1).max(4096),
});

export const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export type CreateMessageInput = z.infer<typeof createMessageSchema>;
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;
