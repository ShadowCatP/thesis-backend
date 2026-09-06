import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { Observable } from 'rxjs';

@Injectable()
export class StreamHookGuard implements CanActivate {
  constructor(private configService: ConfigService) {}

  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const secret = req.headers['x-hook-secret'];
    const expected =
      this.configService.getOrThrow<string>('STREAM_HOOK_SECRET');

    if (secret !== expected) {
      throw new UnauthorizedException();
    }

    return true;
  }
}
