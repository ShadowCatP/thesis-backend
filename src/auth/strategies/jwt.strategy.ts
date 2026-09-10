import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { JwtPayload } from '../types/jwt-payload.type';
import { getCookie } from '../../common/utils/cookies';
import { ACCESS_COOKIE_NAME } from '../auth.config';
import { AccessTokenUser } from '../types/current-user.type';

const getAccessCookie = getCookie(ACCESS_COOKIE_NAME);

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        getAccessCookie,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      secretOrKey: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  validate(payload: JwtPayload): AccessTokenUser {
    return {
      id: payload.sub,
      email: payload.email,
      username: payload.username,
    };
  }
}
