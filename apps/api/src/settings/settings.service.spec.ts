import { BadRequestException } from '@nestjs/common';
import { SettingsService } from './settings.service';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function make() {
  const row = { id: 'default', logoFile: null as string | null, logoUpdatedAt: null as Date | null };
  const prisma = {
    systemSetting: {
      upsert: jest.fn().mockResolvedValue(row),
      update: jest.fn().mockResolvedValue(row),
    },
  };
  const audit = { record: jest.fn() };
  return { service: new SettingsService(prisma as never, audit as never), prisma };
}

describe('SettingsService', () => {
  it('refuses a logo that is not a real PNG, JPG or WEBP', async () => {
    const { service, prisma } = make();
    await expect(service.saveLogo({ buffer: Buffer.from('<svg onload="alert(1)"></svg>'), size: 30 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveLogo({ buffer: Buffer.from('not an image at all'), size: 19 })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.systemSetting.update).not.toHaveBeenCalled();
  });

  it('refuses a logo over 2 MB and a missing file', async () => {
    const { service } = make();
    await expect(service.saveLogo({ buffer: png, size: 3 * 1024 * 1024 })).rejects.toThrow('2 MB');
    await expect(service.saveLogo(undefined)).rejects.toThrow('No file');
  });

  it('does not let the university name be emptied, but lets contact details be cleared', async () => {
    const { service, prisma } = make();
    await expect(service.update({ universityName: '   ' })).rejects.toBeInstanceOf(BadRequestException);
    await service.update({ phone: '', primaryColor: '#AA3355' });
    expect(prisma.systemSetting.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ phone: null, primaryColor: '#aa3355' }) }),
    );
  });
});
