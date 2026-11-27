import { randomUUID } from 'crypto';
import { prisma } from '../../config/prisma';
import { HttpError } from '../../utils/error-handler';
import type { ListMessagesOptions, MessageListResponse } from './message.types';

export async function createMessage(input: {
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
}) {
  return prisma.message.create({
    data: {
      id: `msg_${randomUUID()}`,
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      to: input.to,
      text: input.text,
      status: 'QUEUED',
    },
  });
}

export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url');
}

export function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  try {
    const [iso, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
    const createdAt = new Date(iso);
    if (!iso || !id || Number.isNaN(createdAt.getTime())) throw new Error('bad cursor');
    return { createdAt, id };
  } catch {
    throw new HttpError(400, 'Invalid cursor');
  }
}

export async function listConversationMessages(
  opts: ListMessagesOptions,
): Promise<MessageListResponse> {
  const cursor = opts.cursor ? decodeCursor(opts.cursor) : undefined;

  const rows = await prisma.message.findMany({
    where: {
      tenantId: opts.tenantId,
      conversationId: opts.conversationId,
      ...(cursor
        ? {
            OR: [
              { createdAt: { gt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { gt: cursor.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: opts.limit + 1,
  });

  const hasMore = rows.length > opts.limit;
  const items = (hasMore ? rows.slice(0, opts.limit) : rows).map((m) => ({
    id: m.id,
    tenantId: m.tenantId,
    conversationId: m.conversationId,
    to: m.to,
    text: m.text,
    status: m.status,
    createdAt: m.createdAt,
  }));
  const last = items[items.length - 1];

  return {
    items,
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
  };
}

export async function getMessage(id: string) {
  const message = await prisma.message.findUnique({ where: { id } });
  if (!message) throw new HttpError(404, `Message not found: ${id}`);
  return message;
}
