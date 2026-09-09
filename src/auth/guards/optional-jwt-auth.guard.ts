import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccessTokenUser } from '../types/current-user.type';

@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = AccessTokenUser | null>(
    err: unknown,
    user: AccessTokenUser | false,
  ): TUser {
    return (user || null) as TUser;
  }
}
