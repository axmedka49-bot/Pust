import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { OtpService } from './otp.service';

@Module({
  imports: [],
  controllers: [AuthController],
  providers: [AuthService, TokenService, OtpService],
  exports: [AuthService, TokenService, OtpService],
})
export class AuthModule {}