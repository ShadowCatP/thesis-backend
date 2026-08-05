import { ConfigType } from '@nestjs/config';
import { authConfig } from '../auth.config';

export const mockAuthConfig: ConfigType<typeof authConfig> = {
  refreshTokenExpiration: '7d',
  jwt: {
    accessSecret: 'test-access-secret',
    accessExpiration: '15m',
    refreshSecret: 'test-refresh-secret',
    refreshExpiration: '7d',
  },
  refreshCookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/auth',
    maxAge: 604800000, // 7 days in ms
  },
};
