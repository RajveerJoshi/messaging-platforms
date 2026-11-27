import { Request, Response } from 'express';
import { handle } from '../../utils/handle';
import { HttpError } from '../../utils/error-handler';
import { resolveCreateTenant, resolveTenant } from '../../middlewares/tenant.middleware';
import { createMessageSchema, listMessagesQuerySchema } from './message.validation';
import {
  createMessage,
  listConversationMessages,
  getMessage,
} from './message.service';

export const createMessageController = handle(async (req: Request, res: Response) => {
  const body = createMessageSchema.parse(req.body);
  const tenantId = resolveCreateTenant(req, body.tenantId);
  const message = await createMessage({ ...body, tenantId });
  res.status(201).json({
    data: {
      id: message.id,
      tenantId: message.tenantId,
      conversationId: message.conversationId,
      to: message.to,
      status: message.status,
      createdAt: message.createdAt,
    },
  });
});

export const listMessagesController = handle(async (req: Request, res: Response) => {
  const tenantId = resolveTenant(req);
  const { limit, cursor } = listMessagesQuerySchema.parse(req.query);
  const result = await listConversationMessages({
    tenantId,
    conversationId: req.params.conversationId,
    limit,
    cursor,
  });
  res.json({
    data: result.items,
    pagination: { limit, nextCursor: result.nextCursor },
  });
});

export const getMessageController = handle(async (req: Request, res: Response) => {
  const tenantId = resolveTenant(req);
  const message = await getMessage(req.params.messageId);
  if (message.tenantId !== tenantId) {
    throw new HttpError(404, 'Message not found');
  }
  res.json({
    data: {
      id: message.id,
      tenantId: message.tenantId,
      conversationId: message.conversationId,
      to: message.to,
      text: message.text,
      status: message.status,
      statusChangedAt: message.statusChangedAt,
      createdAt: message.createdAt,
      updatedAt: message.updatedAt,
    },
  });
});
