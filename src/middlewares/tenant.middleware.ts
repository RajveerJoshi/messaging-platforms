import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { HttpError } from '../utils/error-handler';

export function resolveTenant(req: Request): string {
  const header = req.header('x-tenant-id');
  if (header && header.trim().length > 0) return header.trim();
  if (env.requireTenantHeader) {
    throw new HttpError(401, 'Missing x-tenant-id header');
  }
  return 'anonymous';
}

export function resolveCreateTenant(req: Request, bodyTenantId?: string): string {
  const header = req.header('x-tenant-id');
  if (header && header.trim().length > 0) {
    if (bodyTenantId && bodyTenantId !== header.trim()) {
      throw new HttpError(403, 'x-tenant-id does not match body tenantId');
    }
    return header.trim();
  }
  if (env.requireTenantHeader) {
    throw new HttpError(401, 'Missing x-tenant-id header');
  }
  return bodyTenantId ?? 'anonymous';
}

export function tenantGuard(req: Request, _res: Response, next: NextFunction): void {
  try {
    resolveTenant(req);
    next();
  } catch (err) {
    next(err);
  }
}
