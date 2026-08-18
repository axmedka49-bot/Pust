import { Injectable } from '@nestjs/common';
import { authenticator } from 'otplib';
import { toDataURL } from 'qrcode';

@Injectable()
export class OtpService {
  /** Generate a new TOTP secret for a user. */
  generateSecret(): string {
    return authenticator.generateSecret();
  }

  /** Build the otpauth:// URI so the user can scan it into an authenticator. */
  buildUri(secret: string, email: string, appName = 'University ERP'): string {
    return authenticator.keyuri(email, appName, secret);
  }

  /** Render a URI as an inline data URL QR code (PNG). */
  async toQrDataUrl(uri: string): Promise<string> {
    return toDataURL(uri, { type: 'image/png', margin: 1 });
  }

  /** Validate a submitted 6-digit TOTP code against the secret. */
  verify(code: string, secret: string): boolean {
    try {
      return authenticator.verify({ token: code, secret });
    } catch {
      return false;
    }
  }
}