import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/auth-user';

interface JwtPayload {
  sub: number;
  role: string;
}

/**
 * Passport strategy that validates the JWT access token sent in the
 * Authorization header and extracts the user info it contains.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_ACCESS_SECRET as string,
    });
  }

  /**
   * Called automatically by Passport after it verifies the token's
   * signature and expiration. Whatever this returns becomes
   * `request.user` in every route protected by this strategy.
   *
   * The user is re-read from the database so that a deactivated account
   * (or a changed role) takes effect immediately, not only when the
   * token expires.
   */
  async validate(payload: JwtPayload): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, active: true },
    });

    if (!user || !user.active) {
      throw new UnauthorizedException();
    }

    return { userId: user.id, role: user.role };
  }
}
