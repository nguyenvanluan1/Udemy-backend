import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import type { AuthUser } from '../common/auth/auth.types';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { QueryEarningsDto } from './dto/query-earnings.dto';
import { EarningsService } from './earnings.service';

/**
 * Controller API Doanh thu dành cho Giảng viên (Thành viên 4, FR-40).
 */
@Controller('instructor/earnings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('Instructor', 'Admin')
export class InstructorEarningsController {
  constructor(private readonly earningsService: EarningsService) {}

  /**
   * Xem dashboard thu nhập của giảng viên đang đăng nhập
   * (Admin có thể truyền thêm ?maGiangVien= để xem hộ một giảng viên bất kỳ).
   */
  @Get()
  getEarnings(
    @CurrentUser() user: AuthUser,
    @Query() query: QueryEarningsDto,
  ) {
    const targetInstructorId =
      user.vaiTro === 'Admin' && query.maGiangVien
        ? query.maGiangVien
        : user.maNguoiDung;
    return this.earningsService.getInstructorEarnings(
      targetInstructorId,
      query,
    );
  }
}
