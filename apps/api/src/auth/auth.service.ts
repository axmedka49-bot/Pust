import { SettingsService } from '../settings/settings.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { Role, User, UserStatus } from '@prisma/client';
import { AuthUser, RoleKey } from '@university-erp/shared';
import { DEFAULT_STUDENT_PASSWORD } from '../common/constants/student-password';
import { PrismaService } from '../prisma/prisma.service';
import { TokenService } from './token.service';
import { OtpService } from './otp.service';
import { MailService } from '../mail/mail.service';
import { AuditService } from '../audit/audit.service';
import { AccessControlService } from '../authorization/access-control.service';
import {
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  RefreshTokenDto,
  TwoFactorVerifyDto,
  VerifyEmailDto,
} from './dto/auth.dto';

const PASSWORD_ROUNDS = 12;

interface LoginResult {
  requiresTwoFactor: boolean;
  mfaToken?: string;
  accessToken?: string;
  refreshToken?: string;
  user?: AuthUser;
}

export type { LoginResult };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly otp: OtpService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly accessControl: AccessControlService,
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
  ) {}

  /** Creates a new self-registered account (defaults to the STUDENT role). */
  async register(dto: RegisterDto, ip?: string): Promise<AuthUser> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing) throw new ConflictException('Email already registered');

    const studentRole = await this.prisma.role.findUnique({
      where: { key: RoleKey.STUDENT },
    });
    if (!studentRole) {
      throw new BadRequestException('Default student role is not configured');
    }

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash: await bcrypt.hash(dto.password, PASSWORD_ROUNDS),
        firstName: dto.firstName,
        lastName: dto.lastName,
        status: UserStatus.PENDING,
        roles: { connect: { id: studentRole.id } },
      },
    });

    await this.sendVerificationEmail(user);
    await this.audit.record({
      userId: user.id,
      action: 'user.register',
      entityType: 'User',
      entityId: user.id,
      ip,
    });

    return this.toAuthUser(user, [studentRole], await this.effectivePermissions(user.id));
  }

  async login(dto: LoginDto, ip?: string): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      include: { roles: true },
    });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const passwordOk = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordOk) throw new UnauthorizedException('Invalid credentials');

    if (user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('Account suspended');
    }

    if (user.twoFactorEnabled) {
      const mfaToken = this.tokens.signVerify({
        sub: user.id,
        email: user.email,
        type: 'mfa',
      });
      return { requiresTwoFactor: true, mfaToken };
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.audit.record({ userId: user.id, action: 'auth.login', entityType: 'User', entityId: user.id, ip });

    return this.issueSession(user);
  }

  /** Completes a 2FA-challenged login. */
  async verifyTwoFactor(dto: TwoFactorVerifyDto & { token: string }, ip?: string): Promise<LoginResult> {
    const payload = this.tokens.verifyVerifyToken(dto.token);
    if (payload.type !== 'mfa') throw new UnauthorizedException('Invalid 2FA session');

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { roles: true },
    });
    if (!user?.twoFactorSecret || !this.otp.verify(dto.code, user.twoFactorSecret)) {
      throw new UnauthorizedException('Invalid two-factor code');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.audit.record({ userId: user.id, action: 'auth.login.2fa', entityType: 'User', entityId: user.id, ip });
    return this.issueSession(user);
  }

  async refresh(dto: RefreshTokenDto): Promise<LoginResult> {
    const payload = this.tokens.verifyRefresh(dto.refreshToken);
    if (payload.type !== 'refresh') throw new UnauthorizedException('Invalid refresh token');
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('Account unavailable');
    }
    return this.issueSession(user);
  }

  async me(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: true },
    });
    if (!user) throw new UnauthorizedException();
    return this.toAuthUser(
      user,
      user.roles,
      await this.accessControl.effectivePermissions(user.id),
    );
  }

  async generateTwoFactorSecret(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const secret = this.otp.generateSecret();
    const uri = this.otp.buildUri(secret, user.email);
    const qrCode = await this.otp.toQrDataUrl(uri);
    return { secret, uri, qrCode };
  }

  async enableTwoFactor(userId: string, code: string): Promise<{ twoFactorEnabled: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    if (!user.twoFactorSecret) throw new BadRequestException('No pending 2FA secret');
    if (!this.otp.verify(code, user.twoFactorSecret)) {
      throw new BadRequestException('Invalid two-factor code');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true },
    });
    await this.audit.record({ userId, action: 'auth.2fa.enabled', entityType: 'User', entityId: userId });
    return { twoFactorEnabled: true };
  }

  async disableTwoFactor(userId: string, code: string): Promise<{ twoFactorEnabled: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    if (!user.twoFactorSecret || !this.otp.verify(code, user.twoFactorSecret)) {
      throw new BadRequestException('Invalid two-factor code');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: false },
    });
    await this.audit.record({ userId, action: 'auth.2fa.disabled', entityType: 'User', entityId: userId });
    return { twoFactorEnabled: false };
  }

  async requestEmailVerification(userId: string): Promise<{ sent: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    await this.sendVerificationEmail(user);
    return { sent: true };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ verified: boolean }> {
    const payload = this.tokens.verifyVerifyToken(dto.token);
    if (payload.type !== 'verify') {
      throw new UnauthorizedException('Invalid verification token');
    }
    await this.prisma.user.update({
      where: { id: payload.sub },
      data: { emailVerified: true, status: UserStatus.ACTIVE },
    });
    return { verified: true };
  }

  async forgotPassword(email: string): Promise<{ sent: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
    if (!user) return { sent: true }; // never leak whether an account exists
    const token = this.tokens.signVerify({ sub: user.id, email: user.email, type: 'reset' });
    const base = this.config.get<string>('WEB_APP_URL', 'http://localhost:3000');
    await this.mail.send({
      to: user.email,
      subject: 'Reset your password',
      html: `<p>Reset your password: <a href="${base}/reset-password?token=${token}">${base}/reset-password?token=${token}</a></p>`,
    });
    return { sent: true };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ reset: boolean }> {
    const payload = this.tokens.verifyVerifyToken(dto.token);
    if (payload.type !== 'reset') throw new UnauthorizedException('Invalid reset token');
    this.refuseStartingPassword(dto.newPassword);
    const hash = await bcrypt.hash(dto.newPassword, PASSWORD_ROUNDS);
    await this.prisma.user.update({
      where: { id: payload.sub },
      data: { passwordHash: hash, mustChangePassword: false },
    });
    return { reset: true };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<{ changed: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Current password is incorrect');
    this.refuseStartingPassword(newPassword);
    if (newPassword === currentPassword) {
      throw new BadRequestException('The new password must be different from the current one');
    }
    const hash = await bcrypt.hash(newPassword, PASSWORD_ROUNDS);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: hash, mustChangePassword: false } });
    await this.audit.record({ userId, action: 'user.password.change', entityType: 'User', entityId: userId });
    return { changed: true };
  }

  // ---------------------------------------------------------------------------

  private refuseStartingPassword(password: string) {
    if (password === DEFAULT_STUDENT_PASSWORD) {
      throw new BadRequestException('Choose a password of your own, not the starting one');
    }
  }

  private async issueSession(user: User): Promise<LoginResult> {
    const roles = await this.prisma.role.findMany({
      where: { users: { some: { id: user.id } } },
    });
    const roleKeys = roles.map((r) => r.key);
    const accessToken = this.tokens.signAccess({
      sub: user.id,
      email: user.email,
      type: 'access',
      roles: roleKeys,
    });
    const refreshToken = this.tokens.signRefresh({
      sub: user.id,
      email: user.email,
      type: 'refresh',
    });
    const authUser = await this.toAuthUser(user, roles, await this.accessControl.effectivePermissions(user.id));
    return { requiresTwoFactor: false, accessToken, refreshToken, user: authUser };
  }

  private async sendVerificationEmail(user: User): Promise<void> {
    const token = this.tokens.signVerify({ sub: user.id, email: user.email, type: 'verify' });
    const base = this.config.get<string>('WEB_APP_URL', 'http://localhost:3000');
    await this.mail.send({
      to: user.email,
      subject: `Verify your ${(await this.settings.get()).systemTitle} account`,
      html: `<p>Verify your email: <a href="${base}/verify-email?token=${token}">${base}/verify-email?token=${token}</a></p>`,
    });
  }

  private async toAuthUser(
    user: User,
    roles: Role[],
    permissions: string[],
  ): Promise<AuthUser> {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      roles: roles.map((r) => r.key as RoleKey),
      permissions: permissions as AuthUser['permissions'],
      campusId: user.campusId,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      mustChangePassword: user.mustChangePassword,
    };
  }

  private async effectivePermissions(userId: string): Promise<string[]> {
    return this.accessControl.effectivePermissions(userId);
  }
}