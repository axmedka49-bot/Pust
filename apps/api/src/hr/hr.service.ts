import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateApplicationDto,
  CreateContractDto,
  CreateHrEmployeeDto,
  CreateJobDto,
  CreateLeaveDto,
  CreatePerformanceDto,
  RejectLeaveDto,
  SetLeaveBalanceDto,
  UpdateApplicationDto,
  UpdateContractDto,
  UpdateHrEmployeeDto,
  UpdateJobDto,
  UpdatePerformanceDto,
} from './dto/hr.dto';

@Injectable()
export class HrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------- Employees

  async listEmployees(params: {
    search?: string;
    department?: string;
    employmentType?: string;
    active?: string;
  }) {
    const where: Prisma.EmployeeWhereInput = {};
    if (params.active !== undefined) where.active = params.active === 'true';
    if (params.department) where.department = { contains: params.department, mode: 'insensitive' };
    if (params.employmentType) where.employmentType = params.employmentType as never;
    if (params.search) {
      where.OR = [
        { firstName: { contains: params.search, mode: 'insensitive' } },
        { lastName: { contains: params.search, mode: 'insensitive' } },
        { employeeId: { contains: params.search, mode: 'insensitive' } },
        { designation: { contains: params.search, mode: 'insensitive' } },
        { email: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.employee.findMany({
      where,
      include: {
        campus: true,
        manager: { select: { id: true, employeeId: true, firstName: true, lastName: true } },
        _count: { select: { contracts: true, leaveRequests: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getEmployee(id: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: {
        campus: true,
        manager: { select: { id: true, employeeId: true, firstName: true, lastName: true } },
        subordinates: { select: { id: true, employeeId: true, firstName: true, lastName: true, designation: true } },
        contracts: { orderBy: { startDate: 'desc' } },
        leaveBalances: true,
        leaveRequests: { orderBy: { createdAt: 'desc' }, take: 20 },
        performanceReviews: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    return employee;
  }

  async createEmployee(dto: CreateHrEmployeeDto, actorId?: string) {
    const data: Prisma.EmployeeCreateInput = {
      employeeId: dto.employeeId,
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phone: dto.phone,
      designation: dto.designation,
      department: dto.department,
      employmentType: dto.employmentType,
      baseSalary: dto.baseSalary,
      hireDate: dto.hireDate ? new Date(dto.hireDate) : undefined,
      gender: dto.gender,
      nationalId: dto.nationalId,
      bankName: dto.bankName,
      bankAccount: dto.bankAccount,
      bankBranch: dto.bankBranch,
      campus: dto.campusId ? { connect: { id: dto.campusId } } : undefined,
      manager: dto.managerId ? { connect: { id: dto.managerId } } : undefined,
    };
    const employee = await this.prisma.employee.create({ data });
    await this.audit.record({
      userId: actorId,
      action: 'hr.employee.create',
      entityType: 'Employee',
      entityId: employee.id,
      meta: { employeeId: dto.employeeId },
    });
    return employee;
  }

  async updateEmployee(id: string, dto: UpdateHrEmployeeDto, actorId?: string) {
    const data: Prisma.EmployeeUpdateInput = {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      phone: dto.phone,
      designation: dto.designation,
      department: dto.department,
      employmentType: dto.employmentType,
      baseSalary: dto.baseSalary,
      hireDate: dto.hireDate ? new Date(dto.hireDate) : undefined,
      gender: dto.gender,
      nationalId: dto.nationalId,
      bankName: dto.bankName,
      bankAccount: dto.bankAccount,
      bankBranch: dto.bankBranch,
      active: dto.active,
      campus: dto.campusId ? { connect: { id: dto.campusId } } : undefined,
      manager: dto.managerId ? { connect: { id: dto.managerId } } : undefined,
    };
    const employee = await this.prisma.employee.update({ where: { id }, data });
    await this.audit.record({
      userId: actorId,
      action: 'hr.employee.update',
      entityType: 'Employee',
      entityId: id,
    });
    return employee;
  }

  // ------------------------------------------------------------- Contracts

  async listContracts(params: { employeeId?: string; status?: string } = {}) {
    const where: Prisma.ContractWhereInput = {};
    if (params.employeeId) where.employeeId = params.employeeId;
    if (params.status) where.status = params.status as never;
    return this.prisma.contract.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeId: true, firstName: true, lastName: true } },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  async createContract(dto: CreateContractDto, actorId?: string) {
    const contract = await this.prisma.contract.create({
      data: {
        contractNo: dto.contractNo,
        employeeId: dto.employeeId,
        type: dto.type,
        title: dto.title,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        salary: dto.salary,
        probationDays: dto.probationDays,
        notes: dto.notes,
      },
      include: { employee: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.contract.create',
      entityType: 'Contract',
      entityId: contract.id,
      meta: { contractNo: dto.contractNo },
    });
    return contract;
  }

  async updateContract(id: string, dto: UpdateContractDto, actorId?: string) {
    const contract = await this.prisma.contract.update({
      where: { id },
      data: {
        type: dto.type,
        title: dto.title,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        salary: dto.salary,
        probationDays: dto.probationDays,
        notes: dto.notes,
        signedByEmployee: dto.signedByEmployee,
        signedByEmployer: dto.signedByEmployer,
        status: dto.status,
      },
      include: { employee: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.contract.update',
      entityType: 'Contract',
      entityId: id,
      meta: dto.status ? { status: dto.status } : undefined,
    });
    return contract;
  }

  async activateContract(id: string, actorId?: string) {
    return this.updateContract(id, { status: 'ACTIVE' }, actorId);
  }

  async terminateContract(id: string, actorId?: string) {
    return this.updateContract(id, { status: 'TERMINATED' }, actorId);
  }

  // ----------------------------------------------------------------- Leave

  async listLeave(params: {
    employeeId?: string;
    status?: string;
    type?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);
    const where: Prisma.LeaveRequestWhereInput = {};
    if (params.employeeId) where.employeeId = params.employeeId;
    if (params.status) where.status = params.status as never;
    if (params.type) where.type = params.type as never;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.leaveRequest.count({ where }),
      this.prisma.leaveRequest.findMany({
        where,
        include: {
          employee: { select: { id: true, employeeId: true, firstName: true, lastName: true, designation: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { data, total, page, limit };
  }

  async createLeaveRequest(dto: CreateLeaveDto, actorId?: string) {
    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (end < start) throw new BadRequestException('End date must be after start date');
    const days =
      dto.days ?? Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);

    const request = await this.prisma.leaveRequest.create({
      data: {
        employeeId: dto.employeeId,
        type: dto.type,
        startDate: start,
        endDate: end,
        days,
        reason: dto.reason,
      },
      include: { employee: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.leave.create',
      entityType: 'LeaveRequest',
      entityId: request.id,
      meta: { type: dto.type, days },
    });
    return request;
  }

  async approveLeave(id: string, actorId?: string) {
    const request = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException('Leave request not found');
    if (request.status !== 'PENDING') throw new BadRequestException('Only pending requests can be approved');

    const year = request.startDate.getFullYear();
    await this.prisma.$transaction(async (tx) => {
      const balance = await tx.leaveBalance.upsert({
        where: { employeeId_year_type: { employeeId: request.employeeId, year, type: request.type } },
        create: { employeeId: request.employeeId, year, type: request.type, used: request.days },
        update: { used: { increment: request.days } },
      });
      if (balance.entitlement > 0 && balance.used > balance.entitlement) {
        throw new BadRequestException('Insufficient leave balance for this request');
      }
      await tx.leaveRequest.update({
        where: { id },
        data: { status: 'APPROVED', approvedBy: actorId, approvedAt: new Date() },
      });
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.leave.approve',
      entityType: 'LeaveRequest',
      entityId: id,
    });
    return this.prisma.leaveRequest.findUnique({ where: { id }, include: { employee: true } });
  }

  async rejectLeave(id: string, dto: RejectLeaveDto, actorId?: string) {
    const request = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException('Leave request not found');
    if (request.status !== 'PENDING') throw new BadRequestException('Only pending requests can be rejected');
    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: { status: 'REJECTED', approvedBy: actorId, approvedAt: new Date(), rejectedReason: dto.reason },
      include: { employee: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.leave.reject',
      entityType: 'LeaveRequest',
      entityId: id,
    });
    return updated;
  }

  async cancelLeave(id: string, actorId?: string) {
    const request = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException('Leave request not found');
    if (request.status !== 'PENDING') throw new BadRequestException('Only pending requests can be cancelled');
    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: { status: 'CANCELLED', approvedBy: actorId, approvedAt: new Date() },
      include: { employee: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.leave.cancel',
      entityType: 'LeaveRequest',
      entityId: id,
    });
    return updated;
  }

  async listLeaveBalances(params: { employeeId?: string; year?: string } = {}) {
    const where: Prisma.LeaveBalanceWhereInput = {};
    if (params.employeeId) where.employeeId = params.employeeId;
    if (params.year) where.year = Number(params.year);
    return this.prisma.leaveBalance.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeId: true, firstName: true, lastName: true } },
      },
      orderBy: [{ employee: { lastName: 'asc' } }, { year: 'desc' }],
    });
  }

  async setLeaveBalance(dto: SetLeaveBalanceDto, actorId?: string) {
    const balance = await this.prisma.leaveBalance.upsert({
      where: {
        employeeId_year_type: {
          employeeId: dto.employeeId,
          year: dto.year,
          type: dto.type ?? 'ANNUAL',
        },
      },
      create: {
        employeeId: dto.employeeId,
        year: dto.year,
        type: dto.type ?? 'ANNUAL',
        entitlement: dto.entitlement,
        used: dto.used,
      },
      update: {
        entitlement: dto.entitlement,
        used: dto.used,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.leave.balance.set',
      entityType: 'LeaveBalance',
      entityId: balance.id,
      meta: { year: dto.year, type: dto.type, entitlement: dto.entitlement },
    });
    return balance;
  }

  // ------------------------------------------------------------ Performance

  async listPerformance(params: { employeeId?: string; status?: string } = {}) {
    const where: Prisma.PerformanceReviewWhereInput = {};
    if (params.employeeId) where.employeeId = params.employeeId;
    if (params.status) where.status = params.status as never;
    return this.prisma.performanceReview.findMany({
      where,
      include: {
        employee: { select: { id: true, employeeId: true, firstName: true, lastName: true, designation: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPerformance(dto: CreatePerformanceDto, actorId?: string) {
    const review = await this.prisma.performanceReview.create({
      data: {
        employeeId: dto.employeeId,
        period: dto.period,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        rating: dto.rating,
        score: dto.score,
        achievements: dto.achievements,
        improvements: dto.improvements,
      },
      include: { employee: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.performance.create',
      entityType: 'PerformanceReview',
      entityId: review.id,
      meta: { period: dto.period },
    });
    return review;
  }

  async updatePerformance(id: string, dto: UpdatePerformanceDto, actorId?: string) {
    const review = await this.prisma.performanceReview.update({
      where: { id },
      data: {
        rating: dto.rating,
        score: dto.score,
        achievements: dto.achievements,
        improvements: dto.improvements,
        status: dto.status,
      },
      include: { employee: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.performance.update',
      entityType: 'PerformanceReview',
      entityId: id,
    });
    return review;
  }

  async submitPerformance(id: string, actorId?: string) {
    return this.updatePerformance(id, { status: 'SUBMITTED' }, actorId);
  }

  async approvePerformance(id: string, actorId?: string) {
    const review = await this.prisma.performanceReview.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Performance review not found');
    if (review.status !== 'SUBMITTED') throw new BadRequestException('Only submitted reviews can be approved');
    const updated = await this.prisma.performanceReview.update({
      where: { id },
      data: { status: 'APPROVED', reviewedBy: actorId, reviewedAt: new Date() },
      include: { employee: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.performance.approve',
      entityType: 'PerformanceReview',
      entityId: id,
    });
    return updated;
  }

  // -------------------------------------------------------------- Recruitment

  async listJobs(params: { status?: string; search?: string } = {}) {
    const where: Prisma.JobPostingWhereInput = {};
    if (params.status) where.status = params.status as never;
    if (params.search) {
      where.OR = [
        { title: { contains: params.search, mode: 'insensitive' } },
        { department: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.jobPosting.findMany({
      where,
      include: { _count: { select: { applications: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getJob(id: string) {
    const job = await this.prisma.jobPosting.findUnique({
      where: { id },
      include: {
        applications: { orderBy: { createdAt: 'desc' } },
        _count: { select: { applications: true } },
      },
    });
    if (!job) throw new NotFoundException('Job posting not found');
    return job;
  }

  async createJob(dto: CreateJobDto, actorId?: string) {
    const job = await this.prisma.jobPosting.create({
      data: {
        title: dto.title,
        department: dto.department,
        location: dto.location,
        type: dto.type,
        description: dto.description,
        requirements: dto.requirements,
        salaryMin: dto.salaryMin,
        salaryMax: dto.salaryMax,
        deadline: dto.deadline ? new Date(dto.deadline) : undefined,
        status: dto.status,
        postedBy: actorId,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.job.create',
      entityType: 'JobPosting',
      entityId: job.id,
      meta: { title: dto.title },
    });
    return job;
  }

  async updateJob(id: string, dto: UpdateJobDto, actorId?: string) {
    const job = await this.prisma.jobPosting.update({
      where: { id },
      data: {
        title: dto.title,
        department: dto.department,
        location: dto.location,
        type: dto.type,
        description: dto.description,
        requirements: dto.requirements,
        salaryMin: dto.salaryMin,
        salaryMax: dto.salaryMax,
        deadline: dto.deadline ? new Date(dto.deadline) : undefined,
        status: dto.status,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.job.update',
      entityType: 'JobPosting',
      entityId: id,
      meta: dto.status ? { status: dto.status } : undefined,
    });
    return job;
  }

  async publishJob(id: string, actorId?: string) {
    return this.updateJob(id, { status: 'PUBLISHED' }, actorId);
  }

  async closeJob(id: string, actorId?: string) {
    return this.updateJob(id, { status: 'CLOSED' }, actorId);
  }

  async listApplications(params: { jobPostingId?: string; status?: string } = {}) {
    const where: Prisma.JobApplicationWhereInput = {};
    if (params.jobPostingId) where.jobPostingId = params.jobPostingId;
    if (params.status) where.status = params.status as never;
    return this.prisma.jobApplication.findMany({
      where,
      include: {
        jobPosting: { select: { id: true, title: true, department: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createApplication(jobId: string, dto: CreateApplicationDto, actorId?: string) {
    const job = await this.prisma.jobPosting.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException('Job posting not found');
    const application = await this.prisma.jobApplication.create({
      data: {
        jobPostingId: jobId,
        applicantName: dto.applicantName,
        email: dto.email,
        phone: dto.phone,
        cvUrl: dto.cvUrl,
        coverLetter: dto.coverLetter,
      },
      include: { jobPosting: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.application.create',
      entityType: 'JobApplication',
      entityId: application.id,
      meta: { jobPostingId: jobId },
    });
    return application;
  }

  async updateApplicationStatus(id: string, dto: UpdateApplicationDto, actorId?: string) {
    const application = await this.prisma.jobApplication.update({
      where: { id },
      data: {
        status: dto.status,
        notes: dto.notes,
      },
      include: { jobPosting: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'hr.application.update',
      entityType: 'JobApplication',
      entityId: id,
      meta: dto.status ? { status: dto.status } : undefined,
    });
    return application;
  }
}
