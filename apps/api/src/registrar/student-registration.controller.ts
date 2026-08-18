import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { StudentRegistrationService } from './student-registration.service';
import { CampusesService } from '../campuses/campuses.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RegisterStudentDto } from './dto/registrar.dto';

@ApiTags('registrar')
@ApiBearerAuth()
@Controller('registrar/students')
export class StudentRegistrationController {
  constructor(
    private readonly registration: StudentRegistrationService,
    private readonly campuses: CampusesService,
  ) {}

  @Get('campuses')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'List campuses available for student registration' })
  listCampuses() {
    return this.campuses.findAll();
  }

  @Post('register')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Submit a new student admission application (pending approval)' })
  register(@Body() dto: RegisterStudentDto, @CurrentUser('id') actorId: string) {
    return this.registration.register(dto, actorId);
  }
}