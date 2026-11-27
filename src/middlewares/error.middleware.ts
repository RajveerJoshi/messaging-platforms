import { Request, Response, NextFunction } from 'express';
import { isHttpError, isZodError } from '../utils/error-handler';

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (isHttpError(err)) {
    res.status(err.statusCode).json({
      error: { code: err.statusCode, message: err.message, details: err.details },
    });
    return;
  }
  if (isZodError(err)) {
    res.status(400).json({
      error: {
        code: 400,
        message: 'Validation failed',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }
  console.error('[unhandled-error]', err);
  res.status(500).json({ error: { code: 500, message: 'Internal server error' } });
}
