import { BadRequestException } from '@nestjs/common';
import { StudentGender } from '@prisma/client';
import { isEmail } from 'class-validator';
import * as ExcelJS from 'exceljs';

export const MAX_IMPORT_ROWS = 500;

export const COLUMNS = [
  { key: 'firstName', header: 'First name', required: true, width: 18 },
  { key: 'lastName', header: 'Last name', required: true, width: 18 },
  { key: 'email', header: 'Email', required: true, width: 30 },
  { key: 'phone', header: 'Phone', required: false, width: 18 },
  { key: 'gender', header: 'Gender', required: false, width: 12 },
  { key: 'dateOfBirth', header: 'Date of birth', required: false, width: 16 },
  { key: 'nationalId', header: 'National ID', required: false, width: 18 },
  { key: 'address', header: 'Address', required: false, width: 30 },
] as const;

type Key = (typeof COLUMNS)[number]['key'];

export interface ImportRow {
  /** Row number in the spreadsheet. */
  row: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: StudentGender;
  dateOfBirth: string;
  nationalId: string;
  address: string;
  errors: string[];
}

const GENDERS: Record<string, StudentGender> = {
  '': 'NOT_SPECIFIED',
  m: 'MALE',
  male: 'MALE',
  f: 'FEMALE',
  female: 'FEMALE',
  other: 'OTHER',
};

const plain = (header: string) => header.toLowerCase().replace(/[^a-z]/g, '');

/** What a person sees in a cell, whatever Excel stored there (links, formulas, dates). */
function text(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('richText' in value) return value.richText.map((part) => part.text).join('').trim();
    if ('text' in value) return text(value.text as ExcelJS.CellValue);
    if ('result' in value) return text(value.result as ExcelJS.CellValue);
    return '';
  }
  return String(value).trim();
}

function birthDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  // Rejects days that do not exist, such as 2005-02-30.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date > new Date() || date.getUTCFullYear() < 1900 ? null : value;
}

/** Reads the first sheet and checks everything that can be checked without the database. */
export async function readStudentRows(buffer: Buffer): Promise<ImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new BadRequestException('This is not an Excel (.xlsx) file. Download the template and fill it in');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException('The file has no sheet');

  const columns = new Map<Key, number>();
  sheet.getRow(1).eachCell((cell, index) => {
    const found = COLUMNS.find((c) => plain(c.header) === plain(text(cell.value)));
    if (found) columns.set(found.key, index);
  });
  const missing = COLUMNS.filter((c) => c.required && !columns.has(c.key)).map((c) => c.header);
  if (missing.length) throw new BadRequestException(`The first row must have these columns: ${missing.join(', ')}`);

  const rows: ImportRow[] = [];
  const emails = new Map<string, number>();
  sheet.eachRow((line, number) => {
    if (number === 1) return;
    const read = (key: Key) => (columns.has(key) ? text(line.getCell(columns.get(key)!).value) : '');
    if (COLUMNS.every((c) => !read(c.key))) return;

    const errors: string[] = [];
    const firstName = read('firstName');
    const lastName = read('lastName');
    const email = read('email').toLowerCase();
    const gender = GENDERS[read('gender').toLowerCase()];
    const born = read('dateOfBirth');
    if (!firstName) errors.push('First name is missing');
    if (!lastName) errors.push('Last name is missing');
    if (!email) errors.push('Email is missing');
    else if (!isEmail(email)) errors.push('Email is not valid');
    else if (emails.has(email)) errors.push(`Same email as row ${emails.get(email)}`);
    else emails.set(email, number);
    if (!gender) errors.push('Gender must be Male, Female or Other');
    if (born && !birthDate(born)) errors.push('Date of birth must be a past date written as YYYY-MM-DD');

    rows.push({
      row: number,
      firstName,
      lastName,
      email,
      phone: read('phone'),
      gender: gender ?? 'NOT_SPECIFIED',
      dateOfBirth: born,
      nationalId: read('nationalId'),
      address: read('address'),
      errors,
    });
  });

  if (!rows.length) throw new BadRequestException('The file has no students under the header row');
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new BadRequestException(`Import at most ${MAX_IMPORT_ROWS} students at a time`);
  }
  return rows;
}

/** An empty spreadsheet with the columns the import understands. */
export async function studentTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Students', { views: [{ state: 'frozen', ySplit: 1 }] });
  // Text format keeps the leading zeros of phone and ID numbers.
  sheet.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width, style: { numFmt: '@' } }));
  sheet.getRow(1).font = { bold: true };

  const help = workbook.addWorksheet('Instructions');
  help.getColumn(1).width = 90;
  help.addRows([
    ['Fill one student per row on the Students sheet. Do not rename the columns.'],
    ['Required: First name, Last name, Email. Each email can be used by one student only.'],
    ['Gender: Male, Female or Other. It can be left blank.'],
    ['Date of birth: YYYY-MM-DD, for example 2006-03-25. It can be left blank.'],
    [`At most ${MAX_IMPORT_ROWS} students in one file.`],
  ]);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
