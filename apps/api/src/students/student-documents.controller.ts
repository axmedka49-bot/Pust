import { BadRequestException, Controller, Get, Param, Post, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { Response } from 'express';
import { createReadStream, existsSync } from 'fs';
import { join } from 'path';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { StudentsService } from './students.service';

export const STUDENT_UPLOADS_DIR = join(process.cwd(), 'uploads', 'students');

const slug = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);

@ApiTags('students')
@ApiBearerAuth()
@Controller('students/documents')
export class StudentDocumentsController {
  constructor(private readonly students: StudentsService) {}

  @Post('upload')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: diskStorage({
        destination: STUDENT_UPLOADS_DIR,
        filename: (_req, file, cb) => {
          const ext = file.originalname.includes('.') ? (file.originalname.split('.').pop() ?? '') : '';
          const base = slug(file.originalname.replace(/\.[^.]+$/, '')) || 'file';
          cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}${ext ? `.${ext}` : ''}`);
        },
      }),
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload student documents (multipart "files", max 10)' })
  upload(@UploadedFiles() files?: MulterFile[]) {
    if (!files || files.length === 0) throw new BadRequestException('No files uploaded');
    return files.map((f) => ({
      url: `/api/v1/students/documents/stream/${f.filename}`,
      fileName: f.originalname,
      mimeType: f.mimetype,
      size: f.size,
    }));
  }
}

@ApiTags('students')
@ApiBearerAuth()
@Controller('students/documents')
export class StudentDocumentStreamController {
  @Get('stream/:filename')
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Stream an uploaded student document' })
  stream(@Param('filename') filename: string, @Res() res: Response) {
    const safe = filename.split('/').pop() ?? filename;
    const filePath = join(STUDENT_UPLOADS_DIR, safe);
    if (!existsSync(filePath)) throw new BadRequestException('File not found');
    res.setHeader('Content-Disposition', `attachment; filename="${safe}"`);
    const stream = createReadStream(filePath);
    stream.pipe(res);
  }
}

interface MulterFile {
  originalname: string;
  mimetype: string;
  size: number;
  filename: string;
}