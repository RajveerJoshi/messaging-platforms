export const MESSAGE_STATUSES = ['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const WEBHOOK_STATUSES = ['SENT', 'DELIVERED', 'READ', 'FAILED'] as const;
export type WebhookStatus = (typeof WEBHOOK_STATUSES)[number];

export const STATUS_RANK: Record<string, number> = {
  QUEUED: 0,
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
};

export const TERMINAL_STATUSES = new Set<string>(['READ', 'FAILED']);

export const E164_LIKE = /^\+?[1-9]\d{6,14}$/;
