import { Request, Response } from 'express';
import { prisma } from '../../config/prisma';

export async function healthController(_req: Request, res: Response) {
  let db: 'up' | 'down' = 'up';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    console.error('[health] db check failed:', err);
    db = 'down';
  }
  const healthy = db === 'up';
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    uptime: process.uptime(),
    db,
    timestamp: new Date().toISOString(),
  });
}
