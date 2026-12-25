import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { join } from 'path';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { StudentPortalService } from './student-portal.service';
import { sendPdf } from '../academics/transcript';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

const slug = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);

@ApiTags('students')
@ApiBearerAuth()
@Controller('students/me')
export class StudentPortalController {
  constructor(private readonly portal: StudentPortalService) {}

  @Get('profile')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'The authenticated student\'s own record' })
  profile(@CurrentUser('id') userId: string) {
    return this.portal.profile(userId);
  }

  @Get('courses')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Courses the authenticated student is enrolled in' })
  courses(@CurrentUser('id') userId: string) {
    return this.portal.courses(userId);
  }

  @Get('current-semester')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'The running semester and its academic year' })
  currentSemester(@CurrentUser('id') userId: string) {
    return this.portal.currentSemester(userId);
  }

  @Get('attendance')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Attendance records and per-course summaries' })
  attendance(@CurrentUser('id') userId: string) {
    return this.portal.attendance(userId);
  }

  @Get('assignments')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Assignments and the student\'s submission status' })
  assignments(@CurrentUser('id') userId: string) {
    return this.portal.assignments(userId);
  }

  @Get('assignments/:id')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'A single assignment with its questions and the student\'s submission' })
  assignmentDetail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.portal.assignmentDetail(userId, id);
  }

  @Post('assignments/:id/submit')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: join(process.cwd(), 'uploads'),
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
  @ApiOperation({ summary: 'Submit an assignment (text answers, optional file, or MCQ selections)' })
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body('content') content?: string,
    @Body('answers') answers?: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.portal.submitAssignment(userId, id, content ?? '', file, answers);
  }

  @Get('results')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Per-course results' })
  results(@CurrentUser('id') userId: string, @Query('semesterId') semesterId?: string) {
    return this.portal.results(userId, semesterId);
  }

  @Get('exam-marks')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Released exam marks per course' })
  examMarks(@CurrentUser('id') userId: string, @Query('semesterId') semesterId?: string) {
    return this.portal.examMarks(userId, semesterId);
  }

  @Get('transcript')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Transcript with computed GPA' })
  transcript(@CurrentUser('id') userId: string) {
    return this.portal.transcript(userId);
  }

  @Get('transcript/pdf')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Transcript as a PDF' })
  async transcriptPdf(@CurrentUser('id') userId: string, @Res() res: Response) {
    sendPdf(res, 'transcript.pdf', await this.portal.transcriptPdf(userId));
  }

  @Get('fees')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Invoices, payments and outstanding balance' })
  fees(@CurrentUser('id') userId: string) {
    return this.portal.fees(userId);
  }

  @Get('payments/:paymentId/receipt')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Download PDF receipt for a payment' })
  async paymentReceipt(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @CurrentUser('id') userId: string,
    @Res() res: Response,
  ) {
    const buffer = await this.portal.paymentReceipt(userId, paymentId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="receipt-${paymentId.slice(-6)}.pdf"`);
    res.send(buffer);
  }

  @Get('notifications')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Notifications for the student' })
  notifications(@CurrentUser('id') userId: string) {
    return this.portal.notifications(userId);
  }

  @Patch('notifications/:id/read')
  @Permissions(Permission.VIEW_OWN_RECORDS)
  @ApiOperation({ summary: 'Mark a notification as read' })
  markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.portal.markNotificationRead(userId, id);
  }
}