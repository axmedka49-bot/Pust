import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateRoleDto, UpdateRoleDto } from './dto/role.dto';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll() {
    return this.prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: { permissions: { orderBy: { key: 'asc' } } },
    });
  }

  async findById(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { permissions: true, users: { select: { id: true, email: true } } },
    });
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  async create(dto: CreateRoleDto) {
    const key = dto.key.toUpperCase().replace(/\s+/g, '_');
    const exists = await this.prisma.role.findUnique({ where: { key } });
    if (exists) throw new BadRequestException('Role key already exists');
    const role = await this.prisma.role.create({
      data: { key, name: dto.name, description: dto.description, system: false },
    });
    await this.audit.record({ action: 'role.create', entityType: 'Role', entityId: role.id });
    return role;
  }

  async update(id: string, dto: UpdateRoleDto) {
    await this.ensureExists(id);
    const role = await this.prisma.role.update({ where: { id }, data: dto });
    await this.audit.record({ action: 'role.update', entityType: 'Role', entityId: id });
    return role;
  }

  async assignPermissions(id: string, permissionKeys: string[]) {
    await this.ensureExists(id);
    const permissions = await this.prisma.permission.findMany({
      where: { key: { in: permissionKeys } },
    });
    if (permissions.length !== new Set(permissionKeys).size) {
      throw new BadRequestException('One or more permissions do not exist');
    }
    const role = await this.prisma.role.update({
      where: { id },
      data: { permissions: { set: permissions.map((p) => ({ id: p.id })) } },
      include: { permissions: true },
    });
    await this.audit.record({
      action: 'role.permissions.assign',
      entityType: 'Role',
      entityId: id,
      meta: { permissionKeys },
    });
    return role;
  }

  private async ensureExists(id: string) {
    const count = await this.prisma.role.count({ where: { id } });
    if (!count) throw new NotFoundException('Role not found');
  }
}