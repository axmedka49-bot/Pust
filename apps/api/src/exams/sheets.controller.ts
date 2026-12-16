import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SheetAction, SheetsService } from './sheets.service';
import { AssessmentItemDto, DistributionDto, ResultChangeDto, SaveSheetDto } from './dto/sheets.dto';
import { ChangeDecision, ResultChangesService } from './result-changes.service';
import { AccessControlService } from '../authorization/access-control.service';

// Lecturers hold the exam permissions for their own courses; these routes cover every course, so
// they need the examination office permission too. Lecturers enter marks in their portal.
const OFFICE = [Permission.MANAGE_EXAMS, Permission.MANAGE_EXAM_OFFICE];
const APPROVERS = [Permission.MANAGE_RESULTS, Permission.MANAGE_EXAM_OFFICE];
// Looking and approving is also open to Deans and Heads of Department, for their own students.
const REVIEWERS = [Permission.APPROVE_RESULTS];

@ApiTags('exams')
@ApiBearerAuth()
@Controller('exams/sheets')
export class SheetsController {
  constructor(
    private readonly sheets: SheetsService,
    private readonly changes: ResultChangesService,
    private readonly access: AccessControlService,
  ) {}

  @Get()
  @Permissions(...REVIEWERS)
  async subjects(@Query('semesterId', ParseUUIDPipe) semesterId: string, @CurrentUser('id') userId: string) {
    return this.sheets.subjects(semesterId, await this.access.departmentScope(userId));
  }

  @Get('distribution')
  @Permissions(...REVIEWERS)
  distribution() {
    return this.sheets.distribution();
  }

  @Put('distribution')
  @Permissions(...APPROVERS)
  saveDistribution(@Body() dto: DistributionDto, @CurrentUser('id') actorId: string) {
    return this.sheets.saveDistribution(dto, actorId);
  }

  @Get(':courseId')
  @Permissions(...REVIEWERS)
  async sheet(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Query('semesterId', ParseUUIDPipe) semesterId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.sheets.sheet(courseId, semesterId, await this.access.departmentScope(userId));
  }

  @Put(':courseId')
  @Permissions(...OFFICE)
  save(@Param('courseId', ParseUUIDPipe) courseId: string, @Body() dto: SaveSheetDto, @CurrentUser('id') actorId: string) {
    return this.sheets.save(courseId, dto, actorId);
  }

  @Post(':courseId/items')
  @Permissions(...OFFICE)
  addItem(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body() dto: AssessmentItemDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.sheets.changeItem(courseId, dto.semesterId, null, dto, actorId);
  }

  @Put(':courseId/items/:itemId')
  @Permissions(...OFFICE)
  editItem(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: AssessmentItemDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.sheets.changeItem(courseId, dto.semesterId, itemId, dto, actorId);
  }

  @Delete(':courseId/items/:itemId')
  @Permissions(...OFFICE)
  removeItem(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Query('semesterId', ParseUUIDPipe) semesterId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.sheets.changeItem(courseId, semesterId, itemId, null, actorId);
  }

  @Post(':courseId/changes')
  @Permissions(...OFFICE)
  requestChange(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body() dto: ResultChangeDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.changes.request(courseId, dto, actorId);
  }

  @Post('changes/:id/:decision')
  @Permissions(...REVIEWERS)
  async decideChange(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('decision') decision: ChangeDecision,
    @CurrentUser('id') actorId: string,
  ) {
    return this.changes.decide(id, decision, actorId, await this.access.departmentScope(actorId));
  }

  @Post(':courseId/approve')
  @Permissions(...REVIEWERS)
  async approve(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Query('semesterId', ParseUUIDPipe) semesterId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.sheets.advance(courseId, semesterId, 'approve', actorId, await this.access.departmentScope(actorId));
  }

  @Post(':courseId/return')
  @Permissions(...REVIEWERS)
  async sendBack(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Query('semesterId', ParseUUIDPipe) semesterId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.sheets.advance(courseId, semesterId, 'return', actorId, await this.access.departmentScope(actorId));
  }

  // Submitting and publishing.
  @Post(':courseId/:action')
  @Permissions(...APPROVERS)
  advance(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Param('action') action: SheetAction,
    @Query('semesterId', ParseUUIDPipe) semesterId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.sheets.advance(courseId, semesterId, action, actorId);
  }
}
