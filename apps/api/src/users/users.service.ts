import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DEFAULT_STUDENT_PASSWORD } from '../common/constants/student-password';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AdminResetPasswordDto, AssignRolesDto, CreateUserDto, UpdateUserDto } from './dto/user.dto';

const PASSWORD_ROUNDS = 12;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(params: { page?: number; limit?: number; search?: string; roleKey?: string; excludeStudents?: boolean }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.UserWhereInput = {};

    if (params.search) {
      where.OR = [
        { email: { contains: params.search, mode: 'insensitive' } },
        { firstName: { contains: params.search, mode: 'insensitive' } },
        { lastName: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    if (params.roleKey) {
      where.roles = { some: { key: params.roleKey } };
    }
    if (params.excludeStudents) {
      where.studentProfile = { is: null };
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: { roles: true, campus: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      data: data.map((u) => this.toSummary(u)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: true, campus: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return this.toSummary(user);
  }

  async create(dto: CreateUserDto, actorId?: string) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing) throw new BadRequestException('Email already in use');

    if (dto.roleKeys?.includes('SUPER_ADMIN')) await this.requireSuperAdmin(actorId);

    const roleConnect = dto.roleKeys?.length
      ? { connect: (await this.resolveRoles(dto.roleKeys)).map((r) => ({ id: r.id })) }
      : undefined;

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash: await bcrypt.hash(dto.password, PASSWORD_ROUNDS),
        firstName: dto.firstName,
        lastName: dto.lastName,
        status: dto.status ?? 'ACTIVE',
        emailVerified: true,
        campusId: dto.campusId || null,
        roles: roleConnect,
      },
    });

    await this.audit.record({
      userId: actorId,
      action: 'user.create',
      entityType: 'User',
      entityId: user.id,
    });
    return this.findById(user.id);
  }

  async update(id: string, dto: UpdateUserDto, actorId?: string) {
    await this.ensureExists(id);
    await this.protectSuperAdmin(id, actorId);
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        ...dto,
        campusId: dto.campusId === undefined ? undefined : dto.campusId || null,
      },
      include: { roles: true, campus: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'user.update',
      entityType: 'User',
      entityId: id,
    });
    return this.toSummary(user);
  }

  async assignRoles(id: string, dto: AssignRolesDto, actorId?: string) {
    await this.ensureExists(id);
    const roles = await this.resolveRoles(dto.roleKeys);
    await this.protectSuperAdmin(id, actorId);
    if (dto.roleKeys.includes('SUPER_ADMIN')) await this.requireSuperAdmin(actorId);

    const droppingSuperAdmin =
      !dto.roleKeys.includes('SUPER_ADMIN') &&
      (await this.prisma.user.count({
        where: { roles: { some: { key: 'SUPER_ADMIN' } } },
      })) <= 1 &&
      (await this.prisma.user.findUnique({
        where: { id },
        include: { roles: true },
      }))?.roles.some((r) => r.key === 'SUPER_ADMIN');

    if (droppingSuperAdmin) {
      throw new BadRequestException(
        'Cannot remove the last Super Administrator account',
      );
    }

    await this.prisma.user.update({
      where: { id },
      data: { roles: { set: roles.map((r) => ({ id: r.id })) } },
    });
    await this.audit.record({
      userId: actorId,
      action: 'user.roles.assign',
      entityType: 'User',
      entityId: id,
      meta: { roles: dto.roleKeys },
    });
    return this.findById(id);
  }

  async resetPassword(id: string, dto: AdminResetPasswordDto, actorId?: string) {
    await this.ensureExists(id);
    await this.protectSuperAdmin(id, actorId);
    const hash = await bcrypt.hash(dto.newPassword, PASSWORD_ROUNDS);
    // Handing someone the starting password again means they must replace it again.
    const mustChangePassword = dto.newPassword === DEFAULT_STUDENT_PASSWORD ? true : undefined;
    await this.prisma.user.update({ where: { id }, data: { passwordHash: hash, mustChangePassword } });
    await this.audit.record({
      userId: actorId,
      action: 'user.password.adminReset',
      entityType: 'User',
      entityId: id,
    });
    return { reset: true };
  }

  private async isSuperAdmin(userId: string) {
    return (await this.prisma.user.count({ where: { id: userId, roles: { some: { key: 'SUPER_ADMIN' } } } })) > 0;
  }

  private async requireSuperAdmin(actorId?: string) {
    if (!actorId || !(await this.isSuperAdmin(actorId))) {
      throw new ForbiddenException('Only a Super Administrator can do this');
    }
  }

  private async protectSuperAdmin(targetId: string, actorId?: string) {
    if (await this.isSuperAdmin(targetId)) await this.requireSuperAdmin(actorId);
  }

  private async resolveRoles(keys: string[]) {
    const roles = await this.prisma.role.findMany({ where: { key: { in: keys } } });
    if (roles.length !== new Set(keys).size) {
      throw new BadRequestException('One or more roles do not exist');
    }
    return roles;
  }

  private async ensureExists(id: string) {
    const count = await this.prisma.user.count({ where: { id } });
    if (!count) throw new NotFoundException('User not found');
  }

  private toSummary(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    status: string;
    emailVerified: boolean;
    twoFactorEnabled: boolean;
    lastLoginAt: Date | null;
    createdAt: Date;
    campusId: string | null;
    roles: { key: string; name: string }[];
    campus?: { id: string; name: string } | null;
  }) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      status: user.status,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      campusId: user.campusId,
      campus: user.campus,
      roles: user.roles.map((r) => r.key),
    };
  }
}