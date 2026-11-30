import { SetMetadata } from '@nestjs/common';
export const ROLES_KEY = 'required_roles';
export const PERMISSIONS_KEY = 'required_permissions';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
export const RequirePermissions = (...permissions: string[]) => SetMetadata(PERMISSIONS_KEY, permissions);
