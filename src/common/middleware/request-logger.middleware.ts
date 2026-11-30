import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestLoggerMiddleware.name);
  use(req: Request, res: Response, next: NextFunction) {
    const incoming=req.header('x-request-id');
    const requestId=incoming&&/^[a-zA-Z0-9._-]{1,100}$/.test(incoming)?incoming:randomUUID();
    res.setHeader('X-Request-Id', requestId);
    const started = Date.now();
    res.on('finish', () => this.logger.log(`${requestId} ${req.method} ${req.path} ${res.statusCode} ${Date.now()-started}ms`));
    next();
  }
}
