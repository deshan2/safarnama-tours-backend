import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY, ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    const permissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);
    const user = context.switchToHttp().getRequest().user;
    if (!user) throw new ForbiddenException('Access denied');
    if (roles?.length && !roles.some(role => user.roles?.includes(role))) throw new ForbiddenException('Insufficient role');
    if (permissions?.length && !permissions.every(permission => user.permissions?.includes(permission))) throw new ForbiddenException('Missing required permission');
    return true;
  }
}
