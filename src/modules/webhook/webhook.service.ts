import { prisma } from '../../config/prisma';
import { HttpError } from '../../utils/error-handler';
import { STATUS_RANK, TERMINAL_STATUSES } from '../../constants/messages';
import type { WebhookEventInput, WebhookOutcome, WebhookResult } from './webhook.types';

type TransitionDecision =
  | { kind: 'apply' }
  | { kind: 'noop' }
  | { kind: 'stale'; reason: string };

function decideTransition(current: string, next: string): TransitionDecision {
  if (next === 'FAILED') {
    if (current === 'FAILED') return { kind: 'noop' };
    return { kind: 'apply' };
  }
  if (TERMINAL_STATUSES.has(current)) {
    if (current === next) return { kind: 'noop' };
    return { kind: 'stale', reason: `message already in terminal status ${current}` };
  }
  const currentRank = STATUS_RANK[current];
  const nextRank = STATUS_RANK[next];
  if (currentRank === undefined || nextRank === undefined) {
    return { kind: 'stale', reason: `unknown status involved: ${current} -> ${next}` };
  }
  if (nextRank === currentRank) return { kind: 'noop' };
  if (nextRank > currentRank) return { kind: 'apply' };
  return { kind: 'stale', reason: `event would regress status ${current} -> ${next}` };
}

function outcomeFor(decision: TransitionDecision): WebhookOutcome {
  if (decision.kind === 'apply') return 'APPLIED';
  if (decision.kind === 'noop') return 'NOOP';
  return 'IGNORED_STALE';
}

function duplicateResult(input: WebhookEventInput, outcome: string): WebhookResult {
  return {
    duplicate: true,
    eventId: input.eventId,
    messageId: input.messageId,
    outcome: outcome === 'APPLIED' ? 'APPLIED' : 'IGNORED_STALE',
    reason: 'eventId already processed',
  };
}

export async function processWebhookEvent(input: WebhookEventInput): Promise<WebhookResult> {
  const existing = await prisma.webhookEvent.findUnique({ where: { id: input.eventId } });
  if (existing) return duplicateResult(input, existing.outcome);

  const message = await prisma.message.findUnique({ where: { id: input.messageId } });
  if (!message) {
    throw new HttpError(404, `Unknown messageId: ${input.messageId}`);
  }

  return prisma.$transaction(async (tx) => {
    const dup = await tx.webhookEvent.findUnique({ where: { id: input.eventId } });
    if (dup) return duplicateResult(input, dup.outcome);

    const decision = decideTransition(message.status, input.status);
    const outcome = outcomeFor(decision);

    const event = await tx.webhookEvent.create({
      data: {
        id: input.eventId,
        messageId: input.messageId,
        status: input.status,
        occurredAt: input.occurredAt,
        outcome,
        processedAt: new Date(),
      },
    });

    let messageStatus = message.status;
    if (decision.kind === 'apply') {
      const updated = await tx.message.update({
        where: { id: input.messageId },
        data: { status: input.status, statusChangedAt: input.occurredAt },
      });
      messageStatus = updated.status;
    }

    return {
      duplicate: false,
      eventId: event.id,
      messageId: input.messageId,
      outcome,
      messageStatus,
      reason: decision.kind === 'stale' ? decision.reason : undefined,
    };
  });
}
