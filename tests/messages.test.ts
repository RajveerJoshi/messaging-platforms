import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

const base = {
  tenantId: 'tenant-a',
  conversationId: 'conv-100',
  to: '+919876543210',
  text: 'Your order has shipped',
};

describe('POST /api/v1/messages', () => {
  it('creates a message with status QUEUED', async () => {
    const res = await request(app).post('/api/v1/messages').send(base);
    expect(res.status).toBe(201);
    expect(res.body.data.id).toMatch(/^msg_/);
    expect(res.body.data.status).toBe('QUEUED');
    expect(res.body.data.tenantId).toBe('tenant-a');
  });

  it('rejects invalid payloads with 400', async () => {
    const res = await request(app)
      .post('/api/v1/messages')
      .send({ tenantId: 'tenant-a' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(400);
  });

  it('rejects a bad phone number', async () => {
    const res = await request(app)
      .post('/api/v1/messages')
      .send({ ...base, to: 'not-a-phone' });
    expect(res.status).toBe(400);
  });

  it('rejects oversized text', async () => {
    const res = await request(app)
      .post('/api/v1/messages')
      .send({ ...base, text: 'x'.repeat(5000) });
    expect(res.status).toBe(400);
  });

  it('rejects mismatched x-tenant-id vs body tenantId', async () => {
    const res = await request(app)
      .post('/api/v1/messages')
      .set('x-tenant-id', 'tenant-b')
      .send(base);
    expect(res.status).toBe(403);
  });
});

describe('GET /api/v1/conversations/:conversationId/messages', () => {
  it('paginates in stable order with a cursor', async () => {
    const conv = `conv-page-${Date.now()}`;
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/api/v1/messages')
        .send({ ...base, conversationId: conv, text: `msg ${i}` });
      ids.push(res.body.data.id);
    }

    const page1 = await request(app)
      .get(`/api/v1/conversations/${conv}/messages`)
      .query({ limit: 2 })
      .set('x-tenant-id', 'tenant-a');
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.pagination.nextCursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/api/v1/conversations/${conv}/messages`)
      .query({ limit: 2, cursor: page1.body.pagination.nextCursor })
      .set('x-tenant-id', 'tenant-a');
    expect(page2.body.data).toHaveLength(2);
    expect(page2.body.data[0].id).toBe(ids[2]);

    const page3 = await request(app)
      .get(`/api/v1/conversations/${conv}/messages`)
      .query({ limit: 2, cursor: page2.body.pagination.nextCursor })
      .set('x-tenant-id', 'tenant-a');
    expect(page3.body.data).toHaveLength(1);
    expect(page3.body.data[0].id).toBe(ids[4]);
    expect(page3.body.pagination.nextCursor).toBeNull();
  });

  it('enforces tenant isolation', async () => {
    const conv = `conv-iso-${Date.now()}`;
    await request(app)
      .post('/api/v1/messages')
      .send({ ...base, conversationId: conv });

    const res = await request(app)
      .get(`/api/v1/conversations/${conv}/messages`)
      .set('x-tenant-id', 'tenant-b');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('rejects an invalid cursor', async () => {
    const res = await request(app)
      .get('/api/v1/conversations/conv-100/messages')
      .query({ cursor: '!!!bad!!!' })
      .set('x-tenant-id', 'tenant-a');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/v1/messages/:messageId', () => {
  it('returns message details', async () => {
    const created = await request(app).post('/api/v1/messages').send(base);
    const id = created.body.data.id;

    const res = await request(app)
      .get(`/api/v1/messages/${id}`)
      .set('x-tenant-id', 'tenant-a');
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(id);
    expect(res.body.data.status).toBe('QUEUED');
    expect(res.body.data.statusChangedAt).toBeTruthy();
  });

  it('returns 404 for unknown id and hides cross-tenant messages', async () => {
    const created = await request(app).post('/api/v1/messages').send(base);
    const id = created.body.data.id;

    const missing = await request(app)
      .get('/api/v1/messages/msg_does_not_exist')
      .set('x-tenant-id', 'tenant-a');
    expect(missing.status).toBe(404);

    const crossTenant = await request(app)
      .get(`/api/v1/messages/${id}`)
      .set('x-tenant-id', 'tenant-b');
    expect(crossTenant.status).toBe(404);
  });
});
