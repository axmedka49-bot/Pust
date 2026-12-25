import { registrationsOf, teachingOf } from '../lecturers/teaching';
import { BadRequestException, Controller, ForbiddenException, Get, Param, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { Response } from 'express';
import { createReadStream, existsSync } from 'fs';
import { basename, join } from 'path';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AssignmentsService } from './assignments.service';
import { AccessControlService } from '../authorization/access-control.service';
import { PrismaService } from '../prisma/prisma.service';

export const UPLOADS_DIR = join(process.cwd(), 'uploads');

const slug = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);

@ApiTags('assignments')
@ApiBearerAuth()
@Controller('assignments/uploads')
export class AssignmentUploadsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @Post()
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: UPLOADS_DIR,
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
  @ApiOperation({ summary: 'Upload an assignment file (multipart "file")' })
  upload(@UploadedFile() file?: MulterFile, @CurrentUser('id') actorId?: string) {
    if (!file) throw new BadRequestException('No file uploaded');
    return {
      url: `/api/v1/assignments/uploads/stream/${file.filename}`,
      fileName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    };
  }
}

@ApiTags('assignments')
@ApiBearerAuth()
@Controller('assignments/uploads')
export class AssignmentStreamController {
  constructor(
    private readonly accessControl: AccessControlService,
    private readonly prisma: PrismaService,
  ) {}

  /** The office reads any file, a lecturer those of their own courses, a student their own. */
  @Get('stream/:filename')
  @ApiOperation({ summary: 'Stream an uploaded assignment file' })
  async stream(
    @Param('filename') filename: string,
    @CurrentUser('id') userId: string,
    @Res() res: Response,
  ) {
    const safe = basename(filename);
    const permissions = await this.accessControl.effectivePermissions(userId);
    const office =
      permissions.includes(Permission.MANAGE_ASSIGNMENTS) && permissions.includes(Permission.MANAGE_ACADEMIC);
    if (!office) {
      const submission = await this.prisma.assignmentSubmission.findFirst({
        where: { url: `/api/v1/assignments/uploads/stream/${safe}` },
        select: {
          studentProfileId: true,
          studentProfile: { select: { userId: true } },
          assignment: { select: { courseId: true } },
        },
      });
      let allowed = submission?.studentProfile.userId === userId;
      if (submission && !allowed) {
        // A lecturer opens the work of the students in their own classes only.
        const teaching = await teachingOf(this.prisma, userId, {});
        allowed = Boolean(
          await this.prisma.studentEnrollment.count({
            where: {
              AND: [registrationsOf(teaching, submission.assignment.courseId)],
              studentProfileId: submission.studentProfileId,
            },
          }),
        );
      }
      if (!allowed) throw new ForbiddenException('You do not have access to this file');
    }
    const filePath = join(UPLOADS_DIR, safe);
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