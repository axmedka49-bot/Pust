import { BadRequestException, Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentBrand, loadBrand, pdfLetterhead, xlsxLetterhead } from '../settings/document-brand';

export type ReportFormat = 'csv' | 'xlsx' | 'pdf';

export interface ExportSection {
  title: string;
  rows: (string | number)[][];
}

/** One list with a heading, as shown on screen and in the files. */
export interface ReportTable {
  title: string;
  subtitle: string;
  columns: string[];
  rows: (string | number)[][];
}

export interface ExportFile {
  buffer: Buffer;
  mime: string;
  extension: string;
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Injectable()
export class ReportsExportService {
  constructor(private readonly prisma: PrismaService) {}

  async render(kind: string, format: ReportFormat, sections: ExportSection[]): Promise<ExportFile> {
    const brand = await loadBrand(this.prisma);
    switch (format) {
      case 'csv':
        return { buffer: this.toCsv(sections, brand), mime: 'text/csv', extension: 'csv' };
      case 'xlsx':
        return { buffer: await this.toXlsx(kind, sections, brand), mime: XLSX_MIME, extension: 'xlsx' };
      case 'pdf':
        return { buffer: await this.toPdf(kind, sections, brand), mime: 'application/pdf', extension: 'pdf' };
      default:
        throw new BadRequestException(`Unsupported export format: ${String(format)}`);
    }
  }

  async renderTable(table: ReportTable, format: 'xlsx' | 'pdf'): Promise<ExportFile> {
    const brand = await loadBrand(this.prisma);
    return format === 'xlsx'
      ? { buffer: await this.tableXlsx(table, brand), mime: XLSX_MIME, extension: 'xlsx' }
      : { buffer: await this.tablePdf(table, brand), mime: 'application/pdf', extension: 'pdf' };
  }

  private async tableXlsx(table: ReportTable, brand: DocumentBrand): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = brand.systemTitle;
    const sheet = workbook.addWorksheet(this.sheetName(table.title, 0));
    const top = xlsxLetterhead(workbook, sheet, brand);
    sheet.addRow([table.title]).font = { bold: true, size: 14 };
    sheet.addRow([table.subtitle]);
    sheet.addRow([]);
    sheet.addRow(table.columns).font = { bold: true };
    sheet.addRows(table.rows);
    const header = top + 4;
    sheet.views = [{ state: 'frozen', ySplit: header }];
    sheet.autoFilter = { from: { row: header, column: 1 }, to: { row: header, column: table.columns.length } };
    table.columns.forEach((title, i) => {
      const longest = table.rows.reduce((n, row) => Math.max(n, String(row[i] ?? '').length), title.length);
      sheet.getColumn(i + 1).width = Math.min(Math.max(longest, 8), 60) + 2;
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /** A landscape table: long cells wrap and the column headings repeat on every page. */
  private tablePdf(table: ReportTable, brand: DocumentBrand): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const margin = 30;
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const width = doc.page.width - margin * 2;
      // Columns share the page by how long their text is, within limits.
      const weights = table.columns.map((title, i) => {
        const longest = table.rows.reduce((n, row) => Math.max(n, String(row[i] ?? '').length), title.length * 0.7);
        return Math.min(Math.max(longest, 5), 40);
      });
      const sum = weights.reduce((n, w) => n + w, 0);
      const widths = weights.map((w) => (w / sum) * width);
      const bottom = doc.page.height - margin - 10;

      pdfLetterhead(doc, brand);
      doc.fontSize(14).fillColor('#1e3a8a').text(table.title, margin, doc.y);
      doc.fontSize(9).fillColor('#6b7280');
      doc.text(`${table.subtitle} · Generated ${new Date().toISOString().slice(0, 10)}`);
      let y = doc.y + 8;

      const height = (cells: (string | number)[]) =>
        Math.max(...cells.map((c, i) => doc.heightOfString(String(c ?? ''), { width: widths[i] - 6 }))) + 6;
      const draw = (cells: (string | number)[], bold: boolean) => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
        const h = height(cells);
        if (bold) doc.rect(margin, y, width, h).fill('#e0e7ff');
        doc.fillColor('#1f2937');
        let x = margin;
        cells.forEach((cell, i) => {
          doc.text(String(cell ?? ''), x + 3, y + 3, { width: widths[i] - 6 });
          x += widths[i];
        });
        y += h;
        doc.moveTo(margin, y).lineTo(margin + width, y).lineWidth(0.5).strokeColor('#e5e7eb').stroke();
      };

      draw(table.columns, true);
      for (const row of table.rows) {
        doc.font('Helvetica').fontSize(8);
        if (y + height(row) > bottom) {
          doc.addPage();
          y = margin;
          draw(table.columns, true);
        }
        draw(row, false);
      }
      if (!table.rows.length) doc.fontSize(9).text('Nothing to report.', margin, y + 6);
      doc.end();
    });
  }

  // ---------------------------------------------------------------------- CSV

  private toCsv(sections: ExportSection[], brand: DocumentBrand): Buffer {
    const lines: string[] = [this.escapeCsv(brand.universityName), ''];
    for (const section of sections) {
      lines.push(section.title);
      for (const row of section.rows) {
        lines.push(row.map((cell) => this.escapeCsv(cell)).join(','));
      }
      lines.push('');
    }
    // BOM so Excel renders UTF-8 correctly.
    return Buffer.concat([Buffer.from('\uFEFF'), Buffer.from(lines.join('\r\n'), 'utf8')]);
  }

  private escapeCsv(value: string | number): string {
    const s = String(value ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  // --------------------------------------------------------------------- XLSX

  private async toXlsx(kind: string, sections: ExportSection[], brand: DocumentBrand): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = brand.systemTitle;

    sections.forEach((section, index) => {
      const sheet = workbook.addWorksheet(this.sheetName(section.title, index));
      xlsxLetterhead(workbook, sheet, brand);
      const header = section.rows[0];
      if (header) {
        const headerRow = sheet.addRow(header);
        headerRow.eachCell((cell) => {
          cell.font = { bold: true };
        });
      }
      for (let i = 1; i < section.rows.length; i++) {
        sheet.addRow(section.rows[i]);
      }
      // Widths come from the table, not from the letterhead lines above it.
      const columns = Math.max(...section.rows.map((r) => r.length), 0);
      for (let c = 0; c < columns; c++) {
        const longest = section.rows.reduce((n, r) => Math.max(n, String(r[c] ?? '').length), 10);
        sheet.getColumn(c + 1).width = Math.min(longest, 40) + 2;
      }
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  private sheetName(title: string, index: number): string {
    const clean = title.replace(/[\\/?*[\]:]/g, '').slice(0, 28);
    return clean || `Sheet${index + 1}`;
  }

  // ---------------------------------------------------------------------- PDF

  private async toPdf(kind: string, sections: ExportSection[], brand: DocumentBrand): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      pdfLetterhead(doc, brand);
      doc.fontSize(16).fillColor('#111827').text(titleCase(kind), { align: 'center' });
      doc.moveDown(0.4);
      doc.fontSize(9).fillColor('#6b7280').text(`Generated ${new Date().toLocaleString()}`, { align: 'center' });
      doc.moveDown(1);

      for (const section of sections) {
        doc.fontSize(12).fillColor('#1f2937').text(section.title);
        doc.moveDown(0.3);
        const rows = section.rows;

        // header
        if (rows[0]) {
          doc.font('Helvetica-Bold').fontSize(8).fillColor('#374151');
          doc.text(rows[0].map((c) => String(c ?? '')).join(' | '), {
            width: doc.page.width - 80,
          });
          doc.moveDown(0.1);
        }
        doc.font('Helvetica').fontSize(8).fillColor('#4b5563');
        for (let i = 1; i < rows.length; i++) {
          doc.text(rows[i].map((c) => String(c ?? '')).join(' | '), {
            width: doc.page.width - 80,
            indent: 0,
          });
        }
        doc.moveDown(0.8);
      }

      doc.end();
    });
  }
}

function titleCase(value: string): string {
  return value
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase());
}