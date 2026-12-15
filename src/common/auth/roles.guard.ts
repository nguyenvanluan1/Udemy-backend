import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';
import { normalizeRoleName, type RoleName } from './auth.types';
import type { RequestWithUser } from './jwt-auth.guard';

/**
 * Guard kiểm tra phân quyền theo vai trò (@Roles('Admin'), @Roles('Instructor', 'Admin'), ...).
 * Tự động chuẩn hóa tên vai trò từ DB (HocVien/GiangVien/Admin) để không bị lệch giữa các module.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleName[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Nếu route không gắn @Roles thì cho phép mọi tài khoản đã đăng nhập truy cập.
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const userRole = normalizeRoleName(request.user?.vaiTro);

    if (!request.user || !requiredRoles.includes(userRole as RoleName)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này');
    }

    return true;
  }
}
