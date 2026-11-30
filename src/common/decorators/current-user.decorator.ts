import { createParamDecorator, ExecutionContext } from '@nestjs/common';
export interface AuthenticatedUser { sub: string; email: string; roles: string[]; permissions: string[]; }
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthenticatedUser => ctx.switchToHttp().getRequest().user);
