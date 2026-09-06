import { registerAs } from '@nestjs/config';
import ms from 'ms';

export const ACCESS_COOKIE_NAME = 'accessToken';
export const REFRESH_COOKIE_NAME = 'refreshToken';

export const authConfig = registerAs('auth', () => {
  const accessTokenExpiration = process.env.JWT_ACCESS_EXPIRATION || '15m';
  const refreshTokenExpiration = process.env.JWT_REFRESH_EXPIRATION || '7d';

  const isProd = process.env.NODE_ENV === 'prod';

  return {
    jwt: {
      accessSecret: process.env.JWT_ACCESS_SECRET!,
      accessExpiration: accessTokenExpiration as ms.StringValue,
      refreshSecret: process.env.JWT_REFRESH_SECRET!,
      refreshExpiration: refreshTokenExpiration as ms.StringValue,
    },
    accessTokenExpiration,
    refreshTokenExpiration,
    accessCookieOptions: {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: ms(accessTokenExpiration as ms.StringValue),
    },
    refreshCookieOptions: {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: ms(refreshTokenExpiration as ms.StringValue),
    },
  };
});
