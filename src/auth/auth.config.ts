import { ConfigService, registerAs } from '@nestjs/config';
import type { CookieOptions } from 'express';
import ms from 'ms';

export const ACCESS_COOKIE_NAME = 'accessToken';
export const REFRESH_COOKIE_NAME = 'refreshToken';

export const authConfig = registerAs('auth', () => {
  const configService = new ConfigService();
  const accessTokenExpiration = configService.getOrThrow<string>(
    'JWT_ACCESS_EXPIRATION',
  );
  const refreshTokenExpiration = configService.getOrThrow<string>(
    'JWT_REFRESH_EXPIRATION',
  );

  const jwt = {
    accessSecret: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    accessExpiration: accessTokenExpiration as ms.StringValue,
    refreshSecret: configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
    refreshExpiration: refreshTokenExpiration as ms.StringValue,
  };

  const isProd = configService.get<string>('NODE_ENV', 'dev') === 'prod';

  const accessCookieOptions: CookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'lax' : 'none',
    path: '/',
    maxAge: ms(accessTokenExpiration as ms.StringValue),
  };

  const refreshCookieOptions: CookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'lax' : 'none',
    path: '/auth',
    maxAge: ms(refreshTokenExpiration as ms.StringValue),
  };

  return {
    jwt,
    accessTokenExpiration,
    refreshTokenExpiration,
    accessCookieOptions,
    refreshCookieOptions,
  };
});
