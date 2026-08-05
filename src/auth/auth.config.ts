import { ConfigService, registerAs } from '@nestjs/config';
import type { CookieOptions } from 'express';
import ms from 'ms';
import type { JwtSignOptions } from '@nestjs/jwt';

export const REFRESH_COOKIE_NAME = 'refreshToken';

export const authConfig = registerAs('auth', () => {
  const configService = new ConfigService();
  const refreshTokenExpiration = configService.getOrThrow<string>(
    'JWT_REFRESH_EXPIRATION',
  );

  const jwt = {
    accessSecret: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    accessExpiration: configService.getOrThrow<string>(
      'JWT_ACCESS_EXPIRATION',
    ) as JwtSignOptions['expiresIn'],
    refreshSecret: configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
    refreshExpiration: refreshTokenExpiration as ms.StringValue,
  };

  const refreshCookieOptions: CookieOptions = {
    httpOnly: true,
    secure: configService.get<string>('NODE_ENV', 'dev') === 'prod',
    sameSite: 'lax',
    path: '/auth',
    maxAge: ms(refreshTokenExpiration as ms.StringValue),
  };

  return {
    jwt,
    refreshTokenExpiration,
    refreshCookieOptions,
  };
});
