import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { existsSync, mkdirSync } from 'fs';
import { unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UpdateSettingsDto } from './settings.dto';

export const BRANDING_DIR = join(process.cwd(), 'uploads', 'branding');
if (!existsSync(BRANDING_DIR)) mkdirSync(BRANDING_DIR, { recursive: true });

export type ImageKind = 'logo' | 'favicon';

/** What each uploadable image is called in the database and how large it may be. */
const IMAGES: Record<ImageKind, { file: 'logoFile' | 'faviconFile'; at: 'logoUpdatedAt' | 'faviconUpdatedAt'; max: number; label: string }> = {
  logo: { file: 'logoFile', at: 'logoUpdatedAt', max: 2 * 1024 * 1024, label: 'logo' },
  favicon: { file: 'faviconFile', at: 'faviconUpdatedAt', max: 512 * 1024, label: 'favicon' },
};

/** What a file really is, from its first bytes. SVG is refused: it can carry scripts. */
export function imageType(b: Buffer): { ext: string; mime: string } | null {
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  return null;
}
const MIME_BY_EXT: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  get() {
    return this.prisma.systemSetting.upsert({ where: { id: 'default' }, update: {}, create: {} });
  }

  /** What the login page and every screen need, safe to show without signing in. */
  async branding() {
    const s = await this.get();
    return {
      universityName: s.universityName,
      shortName: s.shortName,
      systemTitle: s.systemTitle,
      primaryColor: s.primaryColor,
      currencySymbol: s.currencySymbol,
      address: s.address,
      phone: s.phone,
      email: s.email,
      website: s.website,
      logoUrl: s.logoFile ? `/api/v1/settings/logo?v=${s.logoUpdatedAt?.getTime() ?? 0}` : null,
      faviconUrl: s.faviconFile ? `/api/v1/settings/favicon?v=${s.faviconUpdatedAt?.getTime() ?? 0}` : null,
    };
  }

  async update(dto: UpdateSettingsDto, actorId?: string) {
    const clean: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(dto)) {
      if (v === undefined) continue;
      const t = typeof v === 'string' ? v.trim() : v;
      // Optional contact fields may be cleared; the names and colour may not.
      if (t === '' && ['address', 'phone', 'email', 'website'].includes(k)) clean[k] = null;
      else if (t === '') throw new BadRequestException(`${k} cannot be empty`);
      else clean[k] = t as string;
    }
    if (clean.primaryColor) clean.primaryColor = clean.primaryColor.toLowerCase();
    const saved = await this.prisma.systemSetting.upsert({
      where: { id: 'default' },
      update: { ...clean, updatedBy: actorId },
      create: { ...clean, updatedBy: actorId },
    });
    await this.audit.record({ userId: actorId, action: 'system.settings.update', entityType: 'SystemSetting', entityId: 'default', meta: { fields: Object.keys(clean) } });
    return saved;
  }

  async saveImage(kind: ImageKind, file: { buffer: Buffer; size: number } | undefined, actorId?: string) {
    const spec = IMAGES[kind];
    if (!file) throw new BadRequestException('No file uploaded');
    if (file.size > spec.max) throw new BadRequestException(`The ${spec.label} must be ${spec.max / 1024 >= 1024 ? `${spec.max / 1024 / 1024} MB` : `${spec.max / 1024} KB`} or smaller`);
    const type = imageType(file.buffer);
    if (!type) throw new BadRequestException(`The ${spec.label} must be a PNG, JPG or WEBP image`);
    const name = `${kind}-${Date.now()}.${type.ext}`;
    await writeFile(join(BRANDING_DIR, name), file.buffer);
    const before = await this.get();
    await this.prisma.systemSetting.update({ where: { id: 'default' }, data: { [spec.file]: name, [spec.at]: new Date(), updatedBy: actorId } });
    const old = before[spec.file];
    if (old) await unlink(join(BRANDING_DIR, old)).catch(() => undefined);
    await this.audit.record({ userId: actorId, action: `system.settings.${kind}`, entityType: 'SystemSetting', entityId: 'default' });
    return this.branding();
  }

  async removeImage(kind: ImageKind, actorId?: string) {
    const spec = IMAGES[kind];
    const before = await this.get();
    const old = before[spec.file];
    if (old) await unlink(join(BRANDING_DIR, old)).catch(() => undefined);
    await this.prisma.systemSetting.update({ where: { id: 'default' }, data: { [spec.file]: null, [spec.at]: null, updatedBy: actorId } });
    await this.audit.record({ userId: actorId, action: `system.settings.${kind}-remove`, entityType: 'SystemSetting', entityId: 'default' });
    return this.branding();
  }

  /** The stored image, for streaming. */
  async image(kind: ImageKind) {
    const spec = IMAGES[kind];
    const s = await this.get();
    const file = s[spec.file];
    const path = file ? join(BRANDING_DIR, file) : null;
    if (!file || !path || !existsSync(path)) throw new NotFoundException(`No ${spec.label} has been uploaded`);
    return { path, mime: MIME_BY_EXT[file.split('.').pop() ?? ''] ?? 'application/octet-stream' };
  }

  // Kept for callers written before the favicon existed.
  saveLogo(file: { buffer: Buffer; size: number } | undefined, actorId?: string) {
    return this.saveImage('logo', file, actorId);
  }
  removeLogo(actorId?: string) {
    return this.removeImage('logo', actorId);
  }
  logo() {
    return this.image('logo');
  }
}
