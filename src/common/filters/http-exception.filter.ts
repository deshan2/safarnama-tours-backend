import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload = exception instanceof HttpException ? exception.getResponse() : 'Internal server error';
    if (status >= 500) this.logger.error(`${request.method} ${request.path}`, exception instanceof Error ? exception.stack : String(exception));
    const message = typeof payload === 'string' ? payload : (payload as any).message ?? 'Request failed';
    response.status(status).json({ success: false, statusCode: status, message, path: request.path, timestamp: new Date().toISOString() });
  }
}
