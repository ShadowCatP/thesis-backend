import { Body, Controller, Inject, Post, Res, UseGuards } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { Response } from 'express';
import { authConfig, REFRESH_COOKIE_NAME } from './auth.config';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { LoginDto } from './dtos/login.dto';
import { RegisterDto } from './dtos/register.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { JwtRefreshGuard } from './guards/jwt-refresh.guard';
import type {
  AccessTokenUser,
  RefreshTokenUser,
} from './types/current-user.type';

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    @Inject(authConfig.KEY) private authCfg: ConfigType<typeof authConfig>,
  ) {}

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, refreshToken } = await this.authService.register(dto);
    res.cookie(
      REFRESH_COOKIE_NAME,
      refreshToken,
      this.authCfg.refreshCookieOptions,
    );
    return { accessToken };
  }

  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, refreshToken } = await this.authService.login(dto);
    res.cookie(
      REFRESH_COOKIE_NAME,
      refreshToken,
      this.authCfg.refreshCookieOptions,
    );
    return { accessToken };
  }

  @UseGuards(JwtRefreshGuard)
  @Post('refresh')
  async refresh(
    @CurrentUser() user: RefreshTokenUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, refreshToken } = await this.authService.refreshToken(
      user.id,
      user.refreshToken,
    );
    res.cookie(
      REFRESH_COOKIE_NAME,
      refreshToken,
      this.authCfg.refreshCookieOptions,
    );
    return { accessToken };
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(
    @CurrentUser() user: AccessTokenUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(user.id);
    res.clearCookie(REFRESH_COOKIE_NAME, this.authCfg.refreshCookieOptions);
    return { success: true };
  }
}
