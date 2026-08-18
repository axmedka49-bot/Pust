import { BadRequestException, Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';

export type ReportFormat = 'csv' | 'xlsx' | 'pdf';

export interface ExportSection {
  title: string;
  rows: (string | number)[][];
}

export interface ExportFile {
  buffer: Buffer;
  mime: string;
  extension: string;
}

@Injectable()
export class ReportsExportService {
  async render(kind: string, format: ReportFormat, sections: ExportSection[]): Promise<ExportFile> {
    switch (format) {
      case 'csv':
        return { buffer: this.toCsv(sections), mime: 'text/csv', extension: 'csv' };
      case 'xlsx':
        return { buffer: await this.toXlsx(kind, sections), mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extension: 'xlsx' };
      case 'pdf':
        return { buffer: await this.toPdf(kind, sections), mime: 'application/pdf', extension: 'pdf' };
      default:
        throw new BadRequestException(`Unsupported export format: ${String(format)}`);
    }
  }

  // ---------------------------------------------------------------------- CSV

  private toCsv(sections: ExportSection[]): Buffer {
    const lines: string[] = [];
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

  private async toXlsx(kind: string, sections: ExportSection[]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'University ERP';

    sections.forEach((section, index) => {
      const sheet = workbook.addWorksheet(this.sheetName(section.title, index));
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
      sheet.columns.forEach((col) => {
        const max = Math.min(
          (col.values ?? []).reduce<number>((acc, v) => Math.max(acc, String(v ?? '').length), 10),
          40,
        );
        col.width = max + 2;
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  private sheetName(title: string, index: number): string {
    const clean = title.replace(/[\\/?*[\]:]/g, '').slice(0, 28);
    return clean || `Sheet${index + 1}`;
  }

  // ---------------------------------------------------------------------- PDF

  private async toPdf(kind: string, sections: ExportSection[]): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(18).fillColor('#111827').text(titleCase(kind), { align: 'center' });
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