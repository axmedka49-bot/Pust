import { Body, Controller, Delete, Get, Patch, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { Response } from 'express';
import { createReadStream } from 'fs';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ImageKind, SettingsService } from './settings.service';
import { UpdateSettingsDto } from './settings.dto';

@ApiTags('settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Public()
  @Get('branding')
  @ApiOperation({ summary: 'Name, logo and colour for the login page and the interface' })
  branding() {
    return this.settings.branding();
  }

  @Public()
  @Get('logo')
  @ApiOperation({ summary: 'The uploaded logo image' })
  async logo(@Res() res: Response) {
    await this.stream('logo', res);
  }

  @Public()
  @Get('favicon')
  @ApiOperation({ summary: 'The uploaded favicon' })
  async favicon(@Res() res: Response) {
    await this.stream('favicon', res);
  }

  private async stream(kind: ImageKind, res: Response) {
    const { path, mime } = await this.settings.image(kind);
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // The web app is on another origin and shows this image, so helmet's same-origin default must be relaxed.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    createReadStream(path).pipe(res);
  }

  @Get()
  @Permissions(Permission.MANAGE_SYSTEM_SETTINGS)
  @ApiOperation({ summary: 'All system settings' })
  get() {
    return this.settings.get();
  }

  @Patch()
  @Permissions(Permission.MANAGE_SYSTEM_SETTINGS)
  @ApiOperation({ summary: 'Change system settings' })
  update(@Body() dto: UpdateSettingsDto, @CurrentUser('id') actorId: string) {
    return this.settings.update(dto, actorId);
  }

  @Post('logo')
  @Permissions(Permission.MANAGE_SYSTEM_SETTINGS)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload the logo (PNG, JPG or WEBP, up to 2 MB; multipart "file")' })
  uploadLogo(@UploadedFile() file: { buffer: Buffer; size: number } | undefined, @CurrentUser('id') actorId: string) {
    return this.settings.saveLogo(file, actorId);
  }

  @Delete('logo')
  @Permissions(Permission.MANAGE_SYSTEM_SETTINGS)
  @ApiOperation({ summary: 'Remove the logo' })
  removeLogo(@CurrentUser('id') actorId: string) {
    return this.settings.removeLogo(actorId);
  }

  @Post('favicon')
  @Permissions(Permission.MANAGE_SYSTEM_SETTINGS)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 512 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload the favicon (square PNG, JPG or WEBP, up to 512 KB; multipart "file")' })
  uploadFavicon(@UploadedFile() file: { buffer: Buffer; size: number } | undefined, @CurrentUser('id') actorId: string) {
    return this.settings.saveImage('favicon', file, actorId);
  }

  @Delete('favicon')
  @Permissions(Permission.MANAGE_SYSTEM_SETTINGS)
  @ApiOperation({ summary: 'Remove the favicon' })
  removeFavicon(@CurrentUser('id') actorId: string) {
    return this.settings.removeImage('favicon', actorId);
  }
}
