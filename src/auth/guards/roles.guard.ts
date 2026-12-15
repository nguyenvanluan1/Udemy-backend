import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    const roleHierarchy: Record<string, string[]> = {
      HocVien: ['HocVien'],
      GiangVien: ['HocVien', 'GiangVien'],
      Admin: ['Admin'],
    };

    const userRole = user?.vaiTro;

    if (!userRole) {
      return false;
    }

    const userPermissions = roleHierarchy[userRole] || [];

    return requiredRoles.some((role) => userPermissions.includes(role));
  }
}
