import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { Strategy } from 'passport-jwt';
import { JwtPayload } from '../types/jwt-payload.type';
import { REFRESH_COOKIE_NAME } from '../auth.config';
import { getCookie } from '../../common/utils/cookies';
import { RefreshTokenUser } from '../types/current-user.type';

const getRefreshCookie = getCookie(REFRESH_COOKIE_NAME);

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(
  Strategy,
  'jwt-refresh',
) {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: getRefreshCookie,
      secretOrKey: configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      passReqToCallback: true,
    });
  }

  validate(req: Request, payload: JwtPayload): RefreshTokenUser {
    const refreshToken = getRefreshCookie(req);
    if (!refreshToken) throw new UnauthorizedException();

    return {
      id: payload.sub,
      email: payload.email,
      username: payload.username,
      refreshToken,
    };
  }
}
