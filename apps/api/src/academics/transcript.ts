import { loadBrand, pdfLetterhead } from '../settings/document-brand';
import { NotFoundException } from '@nestjs/common';
import { Response } from 'express';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';
import { bestAttempts, earnedCredits, gpa, publishedResults } from './results.util';

const COLUMNS = [
  { title: 'Code', width: 70 },
  { title: 'Course', width: 245 },
  { title: 'Credits', width: 55 },
  { title: 'Score', width: 55 },
  { title: 'Grade', width: 45 },
  { title: 'Points', width: 45 },
];
const LEFT = 40;
const WIDTH = 515;
const ROW = 16;

export function sendPdf(res: Response, filename: string, buffer: Buffer) {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': String(buffer.length),
  });
  res.end(buffer);
}

/** Published results by semester, with the GPA of each and the cumulative figures. */
export async function transcriptData(prisma: PrismaService, studentProfileId: string) {
  const student = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    include: {
      user: { select: { firstName: true, lastName: true } },
      academicProgram: { select: { name: true } },
      campus: { select: { name: true } },
    },
  });
  if (!student) throw new NotFoundException('Student not found');

  const results = await publishedResults(prisma, [studentProfileId]);
  const [semesters, supplementary] = await Promise.all([
    prisma.semester.findMany({
      where: { id: { in: results.flatMap((r) => r.semesterId ?? []) } },
      select: { id: true, name: true },
      orderBy: { startDate: 'asc' },
    }),
    prisma.resultVersion.findMany({
      where: { kind: 'SUPPLEMENTARY', status: 'APPLIED', gradeId: { in: results.map((r) => r.id) } },
      select: { gradeId: true },
    }),
  ]);
  const sat = new Set(supplementary.map((s) => s.gradeId));

  // Results without a semester record come from earlier data and are listed first, by name.
  const label = (r: (typeof results)[number]) => r.semester ?? 'Earlier results';
  const earlier = [...new Set(results.filter((r) => !r.semesterId).map(label))];
  const groups = [
    ...earlier.map((name) => ({
      // Told apart from a semester of the same name.
      name: semesters.some((s) => s.name === name) ? `${name} (earlier record)` : name,
      rows: results.filter((r) => !r.semesterId && label(r) === name),
    })),
    ...semesters.map((s) => ({ name: s.name, rows: results.filter((r) => r.semesterId === s.id) })),
  ];

  return {
    studentId: student.studentId,
    name: `${student.user.firstName} ${student.user.lastName}`,
    program: student.academicProgram?.name ?? student.program ?? null,
    campus: student.campus?.name ?? null,
    cgpa: gpa(bestAttempts(results)),
    credits: earnedCredits(results),
    semesters: groups.map((g) => ({
      name: g.name,
      gpa: gpa(g.rows),
      results: g.rows.map((r) => ({ ...r, supplementary: sat.has(r.id) })),
    })),
  };
}

export async function transcriptPdf(prisma: PrismaService, studentProfileId: string): Promise<Buffer> {
  const data = await transcriptData(prisma, studentProfileId);
  const brand = await loadBrand(prisma);
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: LEFT });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    pdfLetterhead(doc, brand);
    doc.fontSize(16).fillColor('#1e3a8a').text('Academic transcript', { align: 'center' });
    if (data.campus) doc.fontSize(10).fillColor('#374151').text(data.campus, { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).fillColor('#111827');
    doc.text(`Name: ${data.name}`);
    doc.text(`Student ID: ${data.studentId}`);
    doc.text(`Program: ${data.program ?? '-'}`);
    doc.text(`Issued: ${new Date().toISOString().slice(0, 10)}`);
    let y = doc.y + 12;

    const room = (height: number) => {
      if (y + height <= doc.page.height - 60) return;
      doc.addPage();
      y = LEFT;
    };
    const row = (cells: string[], colour: string) => {
      let x = LEFT;
      doc.fontSize(9).fillColor(colour);
      cells.forEach((cell, i) => {
        doc.text(cell, x + 3, y + 4, { width: COLUMNS[i].width - 6, height: 11, ellipsis: true, lineBreak: false });
        x += COLUMNS[i].width;
      });
      y += ROW;
    };
    const line = (text: string, size: number, colour: string) => {
      doc.fontSize(size).fillColor(colour).text(text, LEFT, y, { width: WIDTH });
      y = doc.y + 4;
    };

    for (const semester of data.semesters) {
      room(ROW * 4);
      line(semester.name, 11, '#1e3a8a');
      doc.rect(LEFT, y, WIDTH, ROW).fill('#e0e7ff');
      row(COLUMNS.map((c) => c.title), '#111827');
      for (const r of semester.results) {
        room(ROW);
        row(
          [
            r.course.code,
            r.course.title,
            String(r.credits),
            String(r.score),
            `${r.grade ?? '-'}${r.supplementary ? ' (S)' : ''}`,
            r.points.toFixed(1),
          ],
          '#374151',
        );
      }
      room(ROW);
      line(`Semester GPA: ${semester.gpa?.toFixed(2) ?? '-'}`, 9, '#111827');
      y += 8;
    }

    room(60);
    if (!data.semesters.length) line('No published results.', 10, '#374151');
    line(`Cumulative GPA: ${data.cgpa?.toFixed(2) ?? '-'}     Credits earned: ${data.credits}`, 11, '#111827');
    line(
      'A repeated course counts once towards the cumulative figures, at its best attempt. (S) marks a supplementary exam.',
      8,
      '#6b7280',
    );
    doc.end();
  });
}
