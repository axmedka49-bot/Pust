import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';
import { loadBrand, pdfLetterhead } from '../settings/document-brand';
import { TimetableViewService, ViewFilters } from './timetable.service';

const COLUMNS = [
  { title: 'Time', width: 90 },
  { title: 'Course', width: 300 },
  { title: 'Section', width: 130 },
  { title: 'Room', width: 80 },
  { title: 'Lecturer', width: 160 },
];
const ROW = 18;

@Injectable()
export class TimetablePdfService {
  constructor(
    private readonly views: TimetableViewService,
    private readonly prisma: PrismaService,
  ) {}

  /** The weekly view as a list per day, so parallel classes are never left out. */
  async weeklyPdf(filters: ViewFilters): Promise<Buffer> {
    const { semester, days } = await this.views.weekly(filters);
    const brand = await loadBrand(this.prisma);
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      pdfLetterhead(doc, brand);
      doc.fontSize(16).fillColor('#111827').text(`Weekly timetable${semester ? ` - ${semester.name}` : ''}`, { align: 'center' });
      doc.fontSize(8).fillColor('#6b7280').text(`Generated ${new Date().toLocaleString()}`, { align: 'center' });
      let y = doc.y + 12;

      const room = (height: number) => {
        if (y + height <= doc.page.height - 40) return;
        doc.addPage();
        y = 30;
      };
      const row = (cells: string[], colour: string, size: number) => {
        let x = 30;
        doc.fontSize(size).fillColor(colour);
        cells.forEach((cell, i) => {
          doc.text(cell, x + 4, y + 4, { width: COLUMNS[i].width - 8, height: size + 2, ellipsis: true, lineBreak: false });
          x += COLUMNS[i].width;
        });
        y += ROW;
      };

      for (const day of days) {
        room(ROW * 3);
        doc.fontSize(11).fillColor('#1e3a8a').text(day.label, 30, y);
        y += ROW;
        if (!day.slots.length) {
          row(['No classes'], '#6b7280', 9);
          continue;
        }
        doc.rect(30, y, 760, ROW).fill('#e0e7ff');
        row(COLUMNS.map((c) => c.title), '#111827', 9);
        for (const s of day.slots) {
          room(ROW);
          row(
            [
              `${s.startTime}-${s.endTime}`,
              s.course ? `${s.course.code} ${s.course.title}` : (s.title ?? 'Session'),
              s.section ? `${s.section.batch.code} ${s.section.name}` : 'All',
              s.room?.code ?? '-',
              s.lecturer ? `${s.lecturer.firstName} ${s.lecturer.lastName}` : '-',
            ],
            '#374151',
            9,
          );
        }
        y += 6;
      }
      doc.end();
    });
  }
}
