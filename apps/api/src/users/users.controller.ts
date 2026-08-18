import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { UsersService } from './users.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AdminResetPasswordDto, AssignRolesDto, CreateUserDto, UpdateUserDto } from './dto/user.dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Permissions(Permission.MANAGE_USERS)
  @ApiOperation({ summary: 'List users (paginated, searchable)' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('role') roleKey?: string,
    @Query('excludeStudents') excludeStudents?: string,
  ) {
    return this.usersService.findAll({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      roleKey,
      excludeStudents: excludeStudents === 'true',
    });
  }

  @Get(':id')
  @Permissions(Permission.MANAGE_USERS)
  @ApiOperation({ summary: 'Get a single user' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.findById(id);
  }

  @Post()
  @Permissions(Permission.MANAGE_USERS)
  @ApiOperation({ summary: 'Create a user (admin)' })
  create(@Body() dto: CreateUserDto, @CurrentUser('id') actorId: string) {
    return this.usersService.create(dto, actorId);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_USERS)
  @ApiOperation({ summary: 'Update a user profile or status' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.usersService.update(id, dto, actorId);
  }

  @Post(':id/roles')
  @Permissions(Permission.MANAGE_USERS, Permission.MANAGE_ROLES)
  @ApiOperation({ summary: 'Assign role keys to a user' })
  assignRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignRolesDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.usersService.assignRoles(id, dto, actorId);
  }

  @Post(':id/reset-password')
  @Permissions(Permission.MANAGE_USERS)
  @ApiOperation({ summary: 'Admin reset a user password' })
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminResetPasswordDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.usersService.resetPassword(id, dto, actorId);
  }
}