import { UserRole } from '../../generated/prisma/client';

/** Shape of `request.user`, set by JwtStrategy after the token is verified. */
export interface AuthUser {
  userId: number;
  role: UserRole;
}
