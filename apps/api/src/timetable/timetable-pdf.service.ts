import { Injectable, NotFoundException } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';
import { DAYS, toMinutes } from './timetable.util';

@Injectable()
export class TimetablePdfService {
  constructor(private readonly prisma: PrismaService) {}

  /** Build a weekly timetable PDF and return its Buffer. */
  async weeklyPdf(semesterId?: string): Promise<Buffer> {
    const semester = semesterId ? await this.prisma.semester.findUnique({ where: { id: semesterId } }) : null;
    if (semesterId && !semester) throw new NotFoundException('Semester not found');

    const slots = await this.prisma.timetableSlot.findMany({
      where: semesterId ? { semesterId, date: null } : { date: null },
      include: { course: true, room: true, lecturer: { select: { firstName: true, lastName: true } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(16).fillColor('#111827').text(`Weekly Timetable${semester ? ` - ${semester.name}` : ''}`, { align: 'center' });
      doc.moveDown(0.6);
      doc.fontSize(9).fillColor('#6b7280').text(`Generated ${new Date().toLocaleString()}`, { align: 'center' });
      doc.moveDown(0.8);

      const pageWidth = doc.page.width - 60;
      const colWidth = pageWidth / 5;
      const rowHeight = 18;
      const startHour = 8;
      const endHour = 17;
      const hours = endHour - startHour;
      const gridTop = doc.y;
      const header = 22;
      const colX = (i: number) => 30 + i * colWidth;

      // Day headers
      for (let d = 0; d < 5; d++) {
        doc.rect(colX(d), gridTop, colWidth, header).fill(d % 2 ? '#eef2ff' : '#e0e7ff');
        doc.fillColor('#111827').fontSize(10).text(DAYS.slice(0, 5)[d].label, colX(d), gridTop + 6, { width: colWidth, align: 'center' });
      }

      // Session chips
      const placed = new Set<string>();
      for (const slot of slots) {
        if (slot.dayOfWeek > 5 || slot.dayOfWeek < 1) continue;
        const startMin = toMinutes(slot.startTime);
        const rowIndex = Math.max(0, Math.floor((startMin - startHour * 60) / 60));
        const rowKey = `${slot.dayOfWeek}-${rowIndex}`;
        if (placed.has(rowKey)) continue;
        placed.add(rowKey);

        const y = gridTop + header + rowIndex * rowHeight;
        const x = colX(slot.dayOfWeek - 1);
        doc.rect(x + 2, y + 1, colWidth - 4, rowHeight - 2).fill('#fef3c7');
        const code = slot.course?.code ?? slot.title ?? 'Session';
        const room = slot.room?.code ? ` · ${slot.room.code}` : '';
        doc.fillColor('#78350f').fontSize(7.5).text(`${slot.startTime} ${code}${room}`, x + 4, y + 4, {
          width: colWidth - 8,
          height: rowHeight - 8,
          ellipsis: true,
        });
      }

      // Hour labels + gridlines
      for (let h = 0; h < hours; h++) {
        const y = gridTop + header + h * rowHeight;
        doc.fontSize(7).fillColor('#6b7280')
          .text(`${String(startHour + h).padStart(2, '0')}:00`, 8, y - 2);
        doc.moveTo(colX(0), y + rowHeight).lineTo(colX(5), y + rowHeight).lineWidth(0.4).strokeColor('#e5e7eb').stroke();
      }

      doc.moveDown(2).fontSize(8).fillColor('#374151')
        .text(
          'Legend: time, course code, room. Conflicts are reported separately in the Timetable > Conflicts screen.',
          30,
          gridTop + header + hours * rowHeight + 16,
          { width: pageWidth, align: 'center' },
        );

      doc.end();
    });
  }
}