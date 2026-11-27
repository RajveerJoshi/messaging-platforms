import type { WebhookStatus } from '../../constants/messages';

export interface WebhookEventInput {
  eventId: string;
  messageId: string;
  status: WebhookStatus;
  occurredAt: Date;
}

export type WebhookOutcome = 'APPLIED' | 'IGNORED_STALE' | 'NOOP';

export interface WebhookResult {
  duplicate: boolean;
  eventId: string;
  messageId: string;
  outcome: WebhookOutcome;
  messageStatus?: string;
  reason?: string;
}
