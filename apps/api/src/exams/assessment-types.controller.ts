import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SaveComponentsDto } from './dto/sheets.dto';
import { AssessmentTypesService } from './assessment-types.service';

@ApiTags('exams')
@ApiBearerAuth()
@Controller('exams/assessment-types')
export class AssessmentTypesController {
  constructor(private readonly types: AssessmentTypesService) {}

  @Get()
  @Permissions(Permission.APPROVE_RESULTS)
  @ApiOperation({ summary: 'The assessment types every subject is marked in, with their marks' })
  list() {
    return this.types.list();
  }

  @Put()
  @Permissions(Permission.MANAGE_RESULTS, Permission.MANAGE_EXAM_OFFICE)
  @ApiOperation({ summary: 'Add, change, switch off or remove assessment types in one step' })
  save(@Body() dto: SaveComponentsDto, @CurrentUser('id') actorId: string) {
    return this.types.save(dto, actorId);
  }
}
