import { Body, Controller, Get, Post, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { memoryStorage } from 'multer';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { StudentImportService } from './student-import.service';
import { studentTemplate } from './student-import.rows';

class ImportTargetDto {
  @IsUUID()
  batchId: string;

  @IsOptional()
  @IsUUID()
  sectionId?: string;
}

const Sheet = () =>
  UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } }));

type Upload = { buffer: Buffer } | undefined;

@ApiTags('registrar')
@ApiBearerAuth()
@Controller('registrar/students/import')
// Importing creates accounts directly, so it needs the same right as approving an admission.
@Permissions(Permission.MANAGE_ADMISSIONS)
export class StudentImportController {
  constructor(private readonly imports: StudentImportService) {}

  @Get('template')
  @ApiOperation({ summary: 'Download the empty Excel file to fill in' })
  async template() {
    return new StreamableFile(await studentTemplate(), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="students-import.xlsx"',
    });
  }

  @Get('options')
  @ApiOperation({ summary: 'Batches and classes students can be imported into' })
  options() {
    return this.imports.options();
  }

  @Post('preview')
  @Sheet()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Check an Excel file of students without saving anything' })
  preview(@UploadedFile() file: Upload, @Body() dto: ImportTargetDto) {
    return this.imports.preview(file, dto.batchId, dto.sectionId);
  }

  @Post()
  @Sheet()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Create accounts for the valid rows and place them in the batch and class' })
  run(@UploadedFile() file: Upload, @Body() dto: ImportTargetDto, @CurrentUser('id') actorId: string) {
    return this.imports.run(file, dto.batchId, dto.sectionId, actorId);
  }
}
