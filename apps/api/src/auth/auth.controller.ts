import { applyDecorators, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  Body,
  Controller,
  Get,
  Ip,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthUser } from '@university-erp/shared';
import { AuthService } from './auth.service';
import type { LoginResult } from './auth.service';
import { AllowBeforePasswordChange } from '../common/decorators/allow-password-change.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  TwoFactorLoginDto,
  TwoFactorVerifyDto,
  VerifyEmailDto,
} from './dto/auth.dto';

/** At most 20 tries a minute from one address, against password guessing. */
const Limited = () => applyDecorators(UseGuards(ThrottlerGuard), Throttle({ default: { limit: 20, ttl: 60_000 } }));

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Limited()
  @Post('register')
  @ApiOperation({ summary: 'Register a new student account' })
  register(@Body() dto: RegisterDto, @Ip() ip: string): Promise<AuthUser> {
    return this.authService.register(dto, ip);
  }

  @Public()
  @Limited()
  @Post('login')
  @ApiOperation({ summary: 'Log in and receive access + refresh tokens' })
  login(@Body() dto: LoginDto, @Ip() ip: string): Promise<LoginResult> {
    return this.authService.login(dto, ip);
  }

  @Public()
  @Limited()
  @Post('two-factor/verify')
  @ApiOperation({ summary: 'Complete a 2FA-challenged login' })
  verifyTwoFactor(@Body() dto: TwoFactorLoginDto, @Ip() ip: string): Promise<LoginResult> {
    return this.authService.verifyTwoFactor(dto, ip);
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Exchange a refresh token for a new token pair' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @ApiBearerAuth()
  @AllowBeforePasswordChange()
  @Get('me')
  @ApiOperation({ summary: 'Return the current user, roles and permissions' })
  me(@CurrentUser('id') userId: string): Promise<AuthUser> {
    return this.authService.me(userId);
  }

  @ApiBearerAuth()
  @AllowBeforePasswordChange()
  @Post('logout')
  @ApiOperation({ summary: 'Stateless logout (client discards tokens)' })
  logout(@Req() _req: Request): { loggedOut: boolean } {
    return { loggedOut: true };
  }

  @ApiBearerAuth()
  @Post('2fa/generate')
  @ApiOperation({ summary: 'Generate a TOTP secret + QR code for the current user' })
  generateTwoFactor(@CurrentUser('id') userId: string) {
    return this.authService.generateTwoFactorSecret(userId);
  }

  @ApiBearerAuth()
  @Post('2fa/enable')
  @ApiOperation({ summary: 'Enable 2FA after verifying a TOTP code' })
  enableTwoFactor(@CurrentUser('id') userId: string, @Body() dto: TwoFactorVerifyDto) {
    return this.authService.enableTwoFactor(userId, dto.code);
  }

  @ApiBearerAuth()
  @Post('2fa/disable')
  @ApiOperation({ summary: 'Disable 2FA after verifying a TOTP code' })
  disableTwoFactor(@CurrentUser('id') userId: string, @Body() dto: TwoFactorVerifyDto) {
    return this.authService.disableTwoFactor(userId, dto.code);
  }

  @Public()
  @Post('email/verify')
  @ApiOperation({ summary: 'Verify an email address using a signed token' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @ApiBearerAuth()
  @Post('email/resend')
  @ApiOperation({ summary: 'Re-send the email verification message' })
  resendVerification(@CurrentUser('id') userId: string) {
    return this.authService.requestEmailVerification(userId);
  }

  @Public()
  @Limited()
  @Post('password/forgot')
  @ApiOperation({ summary: 'Request a password reset link' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email.trim());
  }

  @Public()
  @Limited()
  @Post('password/reset')
  @ApiOperation({ summary: 'Reset the password using a signed token' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @ApiBearerAuth()
  @AllowBeforePasswordChange()
  @Post('password/change')
  @ApiOperation({ summary: 'Change password (authenticated user provides current + new password)' })
  changePassword(@CurrentUser('id') userId: string, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(userId, dto.currentPassword, dto.newPassword);
  }
}