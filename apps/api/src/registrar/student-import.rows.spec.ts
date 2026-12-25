import * as ExcelJS from 'exceljs';
import { readStudentRows, studentTemplate } from './student-import.rows';

async function file(rows: ExcelJS.CellValue[][]) {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Students').addRows(rows);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

const HEADER = ['First name', 'Last name', 'Email', 'Phone', 'Gender', 'Date of birth'];

describe('student import file', () => {
  it('reads a filled row, including links, numbers and real dates', async () => {
    const [row] = await readStudentRows(
      await file([
        HEADER,
        [' Amina ', 'Ali', { text: 'Amina@Example.com', hyperlink: 'mailto:amina@example.com' }, 615000000, 'f', new Date('2006-03-25')],
      ]),
    );
    expect(row).toMatchObject({
      row: 2,
      firstName: 'Amina',
      email: 'amina@example.com',
      phone: '615000000',
      gender: 'FEMALE',
      dateOfBirth: '2006-03-25',
      errors: [],
    });
  });

  it('explains what is wrong with a row and skips blank ones', async () => {
    const rows = await readStudentRows(
      await file([
        HEADER,
        ['A', 'B', 'a@example.com'],
        [],
        ['', 'B', 'a@example.com', '', 'x', '2005-02-30'],
        ['C', 'D', 'not-an-email'],
      ]),
    );
    expect(rows.map((r) => r.row)).toEqual([2, 4, 5]);
    expect(rows[1].errors).toEqual([
      'First name is missing',
      'Same email as row 2',
      'Gender must be Male, Female or Other',
      'Date of birth must be a past date written as YYYY-MM-DD',
    ]);
    expect(rows[2].errors).toEqual(['Email is not valid']);
  });

  it('refuses files without the columns or without students', async () => {
    await expect(readStudentRows(await file([['Name'], ['A']]))).rejects.toThrow('First name, Last name, Email');
    await expect(readStudentRows(Buffer.from('hello'))).rejects.toThrow('not an Excel');
    await expect(readStudentRows(await studentTemplate())).rejects.toThrow('no students');
  });
});
