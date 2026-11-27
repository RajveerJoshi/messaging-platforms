import { Request, Response } from 'express';
import { handle } from '../../utils/handle';
import { webhookEventSchema } from './webhook.validation';
import { processWebhookEvent } from './webhook.service';

export const webhookController = handle(async (req: Request, res: Response) => {
  const event = webhookEventSchema.parse(req.body);
  const result = await processWebhookEvent(event);
  res.status(result.duplicate ? 200 : 202).json({
    data: {
      duplicate: result.duplicate,
      eventId: result.eventId,
      messageId: result.messageId,
      outcome: result.outcome,
      messageStatus: result.messageStatus,
      reason: result.reason,
    },
  });
});
