import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiExtension } from '@nestjs/swagger';
import { UserRole } from '../../../generated/prisma/client';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../roles.guard';
import { ROLES_KEY } from '../roles.constants';

/**
 * One decorator for route protection:
 *   @Auth()                    -> any logged-in user
 *   @Auth('DOCTOR', 'ADMIN')   -> only these roles
 */
export const Auth = (...roles: UserRole[]) =>
  applyDecorators(
    SetMetadata(ROLES_KEY, roles),
    UseGuards(JwtAuthGuard, RolesGuard),
    ApiBearerAuth(),
    // Shown in Swagger JSON so docs can list who may call each route.
    ApiExtension('x-roles', roles),
  );
