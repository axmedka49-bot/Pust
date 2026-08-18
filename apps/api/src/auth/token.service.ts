import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtVerifyOptions, JwtSignOptions } from '@nestjs/jwt';
import { JwtPayload } from './jwt-payload.interface';

@Injectable()
export class TokenService {
  private readonly access: JwtService;
  private readonly refresh: JwtService;
  private readonly verify: JwtService;

  constructor(private readonly config: ConfigService) {
    this.access = this.create(
      config.get<string>('JWT_ACCESS_SECRET', ''),
      config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
    );
    this.refresh = this.create(
      config.get<string>('JWT_REFRESH_SECRET', ''),
      config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
    );
    this.verify = this.create(
      config.get<string>('JWT_VERIFY_SECRET', ''),
      '10m',
    );
  }

  private create(secret: string, expiresIn: string): JwtService {
    const options: JwtSignOptions = {
      expiresIn: expiresIn as JwtSignOptions['expiresIn'],
      issuer: 'university-erp',
    };
    return new JwtService({ secret, signOptions: options });
  }

  signAccess(payload: JwtPayload): string {
    return this.access.sign(payload);
  }

  signRefresh(payload: JwtPayload): string {
    return this.refresh.sign(payload);
  }

  signVerify(payload: JwtPayload): string {
    return this.verify.sign(payload);
  }

  verifyAccess(token: string): JwtPayload {
    return this.verifyWith(this.access, token);
  }

  verifyRefresh(token: string): JwtPayload {
    return this.verifyWith(this.refresh, token);
  }

  verifyVerifyToken(token: string): JwtPayload {
    return this.verifyWith(this.verify, token);
  }

  private verifyWith(service: JwtService, token: string): JwtPayload {
    try {
      return service.verify<JwtPayload>(token, { issuer: 'university-erp' } as JwtVerifyOptions);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}