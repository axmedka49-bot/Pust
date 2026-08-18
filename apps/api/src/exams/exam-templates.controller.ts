import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ExamTemplatesService } from './exam-templates.service';
import { CreateExamTemplateDto, UpdateExamTemplateDto } from './dto/exam-template.dto';

@ApiTags('exams')
@ApiBearerAuth()
@Controller('exams/templates')
export class ExamTemplatesController {
  constructor(private readonly templates: ExamTemplatesService) {}

  @Get()
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'List standard exam templates' })
  list() {
    return this.templates.list();
  }

  @Post()
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Create a standard exam template' })
  create(@Body() dto: CreateExamTemplateDto, @CurrentUser('id') actorId: string) {
    return this.templates.create(dto, actorId);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Update a standard exam template' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExamTemplateDto, @CurrentUser('id') actorId: string) {
    return this.templates.update(id, dto, actorId);
  }

  @Delete(':id')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Deactivate a standard exam template' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.templates.deactivate(id, actorId);
  }
}