import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest(); const started = Date.now();
    return next.handle().pipe(tap({ next: () => this.logger.log(`${request.method} ${request.path ?? request.url} ${Date.now()-started}ms`), error: () => this.logger.warn(`${request.method} ${request.path ?? request.url} failed after ${Date.now()-started}ms`) }));
  }
}
