export interface CreateMessageInput {
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
}

export interface ListMessagesOptions {
  tenantId: string;
  conversationId: string;
  limit: number;
  cursor?: string;
}

export interface MessageListResponse {
  items: {
    id: string;
    tenantId: string;
    conversationId: string;
    to: string;
    text: string;
    status: string;
    createdAt: Date;
  }[];
  nextCursor: string | null;
}

export interface MessageDetail {
  id: string;
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
  status: string;
  statusChangedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
