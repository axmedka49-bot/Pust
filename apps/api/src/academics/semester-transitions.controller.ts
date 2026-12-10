import { Controller, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SemesterTransitionsService } from './semester-transitions.service';

@ApiTags('academics/semesters')
@ApiBearerAuth()
@Controller('academics/semesters')
export class SemesterTransitionsController {
  constructor(private readonly transitions: SemesterTransitionsService) {}

  @Post(':id/activate')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Activate a semester (marks previous active semester as completed)' })
  activate(@Param('id') id: string, @CurrentUser('id') actorId?: string) {
    return this.transitions.activate(id, actorId);
  }

  @Post(':id/complete')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Mark a semester as completed' })
  complete(@Param('id') id: string, @CurrentUser('id') actorId?: string) {
    return this.transitions.complete(id, actorId);
  }

  @Post(':id/close')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Close a completed semester' })
  close(@Param('id') id: string, @CurrentUser('id') actorId?: string) {
    return this.transitions.close(id, actorId);
  }
}
