import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AccessTokenUser, RefreshTokenUser } from '../types/current-user.type';
import type { Request } from 'express';

export const CurrentUser = createParamDecorator(
  (
    _data: unknown,
    ctx: ExecutionContext,
  ): AccessTokenUser | RefreshTokenUser => {
    const req = ctx.switchToHttp().getRequest<Request>();
    return req.user as AccessTokenUser | RefreshTokenUser;
  },
);
