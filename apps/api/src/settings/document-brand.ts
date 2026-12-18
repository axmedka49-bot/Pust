import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import type ExcelJS from 'exceljs';
import type { PrismaClient } from '@prisma/client';
import { BRANDING_DIR } from './settings.service';

/** What goes at the top of every printed or exported document. */
export interface DocumentBrand {
  universityName: string;
  systemTitle: string;
  primaryColor: string;
  /** Address, phone, email and website that are filled in, on one line. */
  contact: string;
  /** Absolute path of the logo file, when one is uploaded and still on disk. */
  logoPath: string | null;
}

/** Reads the institution's identity. Works with any Prisma client, so a plain function like the transcript can use it. */
export async function loadBrand(prisma: Pick<PrismaClient, 'systemSetting'>): Promise<DocumentBrand> {
  const s = await prisma.systemSetting.upsert({ where: { id: 'default' }, update: {}, create: {} });
  const logo = s.logoFile ? join(BRANDING_DIR, s.logoFile) : null;
  return {
    universityName: s.universityName,
    systemTitle: s.systemTitle,
    primaryColor: s.primaryColor,
    contact: [s.address, s.phone, s.email, s.website].filter(Boolean).join('  ·  '),
    logoPath: logo && existsSync(logo) ? logo : null,
  };
}

interface PdfLike {
  page: { width: number; margins: { left: number; right: number } };
  y: number;
  x: number;
  image(src: string, x: number, y: number, options?: object): unknown;
  font(name: string): PdfLike;
  fontSize(n: number): PdfLike;
  fillColor(c: string): PdfLike;
  text(text: string, x: number, y: number, options?: object): PdfLike;
  moveTo(x: number, y: number): PdfLike;
  lineTo(x: number, y: number): PdfLike;
  lineWidth(n: number): PdfLike;
  strokeColor(c: string): PdfLike;
  stroke(): PdfLike;
}

/**
 * Logo, university name and contact line, centred across the page, with a rule underneath. Leaves the
 * cursor below it. An unreadable logo is skipped: a document must never fail because of its picture.
 */
export function pdfLetterhead(doc: unknown, brand: DocumentBrand, rule = true) {
  const d = doc as PdfLike;
  const left = d.page.margins.left;
  const width = d.page.width - left - d.page.margins.right;
  let y = d.y;
  if (brand.logoPath) {
    try {
      const box = 150;
      d.image(brand.logoPath, left + (width - box) / 2, y, { fit: [box, 52], align: 'center' });
      y += 58;
    } catch {
      /* skip the logo */
    }
  }
  d.font('Helvetica-Bold').fontSize(16).fillColor('#111827').text(brand.universityName, left, y, { width, align: 'center' });
  y = (d as unknown as { y: number }).y;
  if (brand.contact) {
    d.font('Helvetica').fontSize(8).fillColor('#6b7280').text(brand.contact, left, y + 1, { width, align: 'center' });
    y = (d as unknown as { y: number }).y;
  }
  if (rule) {
    y += 6;
    d.moveTo(left, y).lineTo(left + width, y).lineWidth(0.75).strokeColor('#d1d5db').stroke();
    y += 8;
  }
  d.x = left;
  d.y = y;
  d.font('Helvetica');
}

/** Width and height of a PNG or JPEG, so a logo can be placed in a sheet without being stretched. */
function pictureSize(b: Buffer): { width: number; height: number; extension: 'png' | 'jpeg' } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), extension: 'png' };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7), extension: 'jpeg' };
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

/**
 * Logo, university name and contact at the top of a worksheet. Returns how many rows it used, so the
 * caller can put the table below. WEBP logos are not supported by Excel files; the name is still written.
 */
export function xlsxLetterhead(workbook: ExcelJS.Workbook, sheet: ExcelJS.Worksheet, brand: DocumentBrand): number {
  let used = 0;
  if (brand.logoPath) {
    try {
      const buffer = readFileSync(brand.logoPath);
      const size = pictureSize(buffer);
      if (size) {
        const height = 48;
        const width = Math.round((size.width / size.height) * height);
        const id = workbook.addImage({ buffer: buffer as unknown as ExcelJS.Buffer, extension: size.extension });
        sheet.addRow([]).height = 40;
        sheet.addImage(id, { tl: { col: 0, row: sheet.rowCount - 1 }, ext: { width, height } });
        used++;
      }
    } catch {
      /* skip the logo */
    }
  }
  sheet.addRow([brand.universityName]).font = { bold: true, size: 14 };
  used++;
  if (brand.contact) {
    const row = sheet.addRow([brand.contact]);
    row.font = { size: 9, color: { argb: 'FF6B7280' } };
    used++;
  }
  sheet.addRow([]);
  return used + 1;
}
