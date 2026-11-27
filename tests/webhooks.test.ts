import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';

const app = createApp();

async function createQueuedMessage() {
  const res = await request(app).post('/api/v1/messages').send({
    tenantId: 'tenant-a',
    conversationId: 'conv-wh',
    to: '+919876543210',
    text: 'hi',
  });
  return res.body.data.id as string;
}

const evt = (over: Record<string, unknown> = {}) => ({
  eventId: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  messageId: '',
  status: 'SENT',
  occurredAt: new Date().toISOString(),
  ...over,
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/v1/webhooks/provider', () => {
  it('applies a valid status transition', async () => {
    const id = await createQueuedMessage();
    const res = await request(app)
      .post('/api/v1/webhooks/provider')
      .send(evt({ messageId: id, status: 'SENT' }));
    expect(res.status).toBe(202);
    expect(res.body.data.outcome).toBe('APPLIED');
    expect(res.body.data.messageStatus).toBe('SENT');

    const msg = await request(app).get(`/api/v1/messages/${id}`).set('x-tenant-id', 'tenant-a');
    expect(msg.body.data.status).toBe('SENT');
  });

  it('handles duplicate eventId idempotently', async () => {
    const id = await createQueuedMessage();
    const event = evt({ messageId: id, status: 'DELIVERED' });

    const first = await request(app).post('/api/v1/webhooks/provider').send(event);
    expect(first.status).toBe(202);

    const second = await request(app).post('/api/v1/webhooks/provider').send(event);
    expect(second.status).toBe(200);
    expect(second.body.data.duplicate).toBe(true);

    const count = await prisma.webhookEvent.count({ where: { id: event.eventId } });
    expect(count).toBe(1);
  });

  it('ignores out-of-order events that would regress status', async () => {
    const id = await createQueuedMessage();
    await request(app)
      .post('/api/v1/webhooks/provider')
      .send(evt({ messageId: id, status: 'DELIVERED' }));

    const stale = await request(app)
      .post('/api/v1/webhooks/provider')
      .send(evt({ messageId: id, status: 'SENT' }));
    expect(stale.status).toBe(202);
    expect(stale.body.data.outcome).toBe('IGNORED_STALE');

    const msg = await request(app).get(`/api/v1/messages/${id}`).set('x-tenant-id', 'tenant-a');
    expect(msg.body.data.status).toBe('DELIVERED');
  });

  it('allows FAILED from any non-terminal status', async () => {
    const id = await createQueuedMessage();
    const res = await request(app)
      .post('/api/v1/webhooks/provider')
      .send(evt({ messageId: id, status: 'FAILED' }));
    expect(res.status).toBe(202);
    expect(res.body.data.messageStatus).toBe('FAILED');
  });

  it('blocks transitions out of terminal READ', async () => {
    const id = await createQueuedMessage();
    await request(app)
      .post('/api/v1/webhooks/provider')
      .send(evt({ messageId: id, status: 'READ' }));
    const res = await request(app)
      .post('/api/v1/webhooks/provider')
      .send(evt({ messageId: id, status: 'SENT' }));
    expect(res.body.data.outcome).toBe('IGNORED_STALE');
  });

  it('returns 404 for unknown messageId', async () => {
    const res = await request(app)
      .post('/api/v1/webhooks/provider')
      .send(evt({ messageId: 'msg_nope', status: 'SENT' }));
    expect(res.status).toBe(404);
  });

  it('returns 400 for invalid payloads', async () => {
    const res = await request(app)
      .post('/api/v1/webhooks/provider')
      .send({ eventId: 'x', messageId: 'y' });
    expect(res.status).toBe(400);

    const badStatus = await request(app)
      .post('/api/v1/webhooks/provider')
      .send(evt({ messageId: 'msg_x', status: 'BOGUS' }));
    expect(badStatus.status).toBe(400);
  });
});
