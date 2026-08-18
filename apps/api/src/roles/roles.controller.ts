import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission, ROLE_PERMISSIONS } from '@university-erp/shared';
import { RolesService } from './roles.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CreateRoleDto, UpdateRoleDto, AssignPermissionsDto } from './dto/role.dto';

@ApiTags('roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Permissions(Permission.MANAGE_ROLES)
  @ApiOperation({ summary: 'List all roles with their permissions' })
  findAll() {
    return this.rolesService.findAll();
  }

  @Get('permission-matrix')
  @Permissions(Permission.MANAGE_ROLES, Permission.MANAGE_PERMISSIONS)
  @ApiOperation({ summary: 'Canonical role -> permission matrix' })
  permissionMatrix() {
    return ROLE_PERMISSIONS;
  }

  @Get(':id')
  @Permissions(Permission.MANAGE_ROLES)
  @ApiOperation({ summary: 'Get a role by id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.findById(id);
  }

  @Post()
  @Permissions(Permission.MANAGE_ROLES)
  @ApiOperation({ summary: 'Create a custom role' })
  create(@Body() dto: CreateRoleDto) {
    return this.rolesService.create(dto);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_ROLES)
  @ApiOperation({ summary: 'Update a role' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto) {
    return this.rolesService.update(id, dto);
  }

  @Post(':id/permissions')
  @Permissions(Permission.MANAGE_ROLES, Permission.MANAGE_PERMISSIONS)
  @ApiOperation({ summary: 'Set the permission set for a role' })
  assignPermissions(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignPermissionsDto) {
    return this.rolesService.assignPermissions(id, dto.permissionKeys);
  }
}