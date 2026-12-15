import { SetMetadata } from '@nestjs/common';
import type { RoleName } from './auth.types';

export const ROLES_KEY = 'roles';
/** Decorator gắn danh sách vai trò được phép gọi endpoint (ví dụ @Roles('Admin')). */
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);

export const IS_PUBLIC_KEY = 'isPublic';
/** Decorator đánh dấu endpoint công khai, không bắt buộc đăng nhập JWT. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
