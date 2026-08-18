import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { GraduationService } from './graduation.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { GraduateStudentDto } from './dto/registrar.dto';

@ApiTags('registrar')
@ApiBearerAuth()
@Controller('registrar/graduation')
export class GraduationController {
  constructor(private readonly graduation: GraduationService) {}

  @Get('candidates')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Eligibility audit (graduation candidates)' })
  candidates(@Query('programId') programId?: string) {
    return this.graduation.candidates(programId);
  }

  @Get('graduated')
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @ApiOperation({ summary: 'List graduated students' })
  listGraduated() {
    return this.graduation.listGraduated();
  }

  @Post('students/:studentProfileId/graduate')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Confirm graduation for a student' })
  graduate(
    @Param('studentProfileId', ParseUUIDPipe) id: string,
    @Body() dto: GraduateStudentDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.graduation.graduate(id, dto, actorId);
  }
}