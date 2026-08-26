import { ConfigType } from '@nestjs/config';
import { authConfig } from '../auth.config';

export const mockAuthConfig: ConfigType<typeof authConfig> = {
  accessTokenExpiration: '15m',
  refreshTokenExpiration: '7d',
  jwt: {
    accessSecret: 'test-access-secret',
    accessExpiration: '15m',
    refreshSecret: 'test-refresh-secret',
    refreshExpiration: '7d',
  },
  accessCookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/auth',
    maxAge: 900_000, // 15 mins in ms
  },
  refreshCookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/auth',
    maxAge: 604_800_000, // 7 days in ms
  },
};
