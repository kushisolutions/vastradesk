import { SetMetadata } from '@nestjs/common';

export type AppRole = 'SUPER_ADMIN' | 'OWNER' | 'STAFF';
export const ROLES_KEY = 'roles';
export const Roles = (...roles: AppRole[]) => SetMetadata(ROLES_KEY, roles);
