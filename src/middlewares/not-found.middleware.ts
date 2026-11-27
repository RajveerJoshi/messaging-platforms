import { Request, Response, NextFunction } from 'express';

export function notFoundMiddleware(req: Request, res: Response, _next: NextFunction): void {
  res.status(404).json({
    error: { code: 404, message: `Not found: ${req.method} ${req.path}` },
  });
}
