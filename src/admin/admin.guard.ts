import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AccessTokenUser } from '../auth/types/current-user.type';
import { UsersService } from '../users/users.service';

type AdminRequest = Request & { user?: AccessTokenUser };

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private usersService: UsersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminRequest>();
    if (!req.user) throw new UnauthorizedException();

    const dbUser = await this.usersService.findById(req.user.id);
    if (!dbUser?.isAdmin) throw new ForbiddenException('Admin access required');
    return true;
  }
}
