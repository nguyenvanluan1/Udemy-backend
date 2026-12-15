import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY } from './roles.decorator';
import { normalizeRoleName, type AuthUser } from './auth.types';

interface JwtPayload {
  sub?: number | string;
  id?: number | string;
  userId?: number | string;
  maNguoiDung?: number | string;
  email?: string;
  hoTen?: string;
  role?: string;
  vaiTro?: string;
  tenVaiTro?: string;
  exp?: number;
}

export interface RequestWithUser extends Request {
  user?: AuthUser;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

/**
 * Tự xác thực JWT chuẩn HS256 bằng JWT_SECRET (tương thích với token do AuthModule của Thành viên 3 cấp).
 */
export function verifyHs256Jwt(token: string, secret: string): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new UnauthorizedException('Token không hợp lệ');
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  let header: { alg?: string };
  try {
    header = JSON.parse(base64UrlDecode(encodedHeader).toString('utf8')) as {
      alg?: string;
    };
  } catch {
    throw new UnauthorizedException('Token không hợp lệ');
  }

  if (header.alg !== 'HS256') {
    throw new UnauthorizedException('Thuật toán token không được hỗ trợ');
  }

  const expectedSig = createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();
  const actualSig = base64UrlDecode(encodedSignature);

  // So sánh chữ ký bằng timingSafeEqual để tránh tấn công đo thời gian.
  if (
    actualSig.length !== expectedSig.length ||
    !timingSafeEqual(actualSig, expectedSig)
  ) {
    throw new UnauthorizedException('Chữ ký token không hợp lệ');
  }

  let payload: JwtPayload;
  try {
    payload = JSON.parse(
      base64UrlDecode(encodedPayload).toString('utf8'),
    ) as JwtPayload;
  } catch {
    throw new UnauthorizedException('Payload token không hợp lệ');
  }

  if (typeof payload.exp === 'number') {
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp < nowSec) {
      throw new UnauthorizedException('Token đã hết hạn');
    }
  }

  return payload;
}

/**
 * Guard xác thực người dùng cho các API của Thành viên 4:
 * - Bỏ qua nếu endpoint có @Public().
 * - Hỗ trợ dùng lại req.user nếu guard của Thành viên 3 đã chạy trước.
 * - Giải mã Bearer JWT, kiểm tra trạng thái tài khoản HoatDong và lấy vai trò từ bảng NguoiDung/VaiTro.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<RequestWithUser>();

    // Trường hợp Passport/AuthGuard khác đã xác thực sẵn và gán req.user.
    if (req.user && typeof req.user === 'object') {
      const existing = req.user as AuthUser & Record<string, unknown>;
      const rawId =
        existing.maNguoiDung ?? existing.userId ?? existing.sub ?? existing.id;
      const maNguoiDung = Number(rawId);
      if (Number.isInteger(maNguoiDung) && maNguoiDung > 0) {
        req.user = {
          maNguoiDung,
          email: existing.email,
          hoTen: existing.hoTen,
          vaiTro: normalizeRoleName(
            (existing.vaiTro ?? existing.tenVaiTro ?? existing.role) as
              | string
              | undefined,
          ),
        };
        return true;
      }
    }

    // Xác thực token từ header Authorization: Bearer <token>.
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const secret = process.env['JWT_SECRET'];
      if (!secret) {
        throw new UnauthorizedException('Thiếu cấu hình JWT_SECRET');
      }

      const payload = verifyHs256Jwt(token, secret);
      const rawId =
        payload.maNguoiDung ?? payload.sub ?? payload.userId ?? payload.id;
      const maNguoiDung = Number(rawId);
      if (!Number.isInteger(maNguoiDung) || maNguoiDung <= 0) {
        throw new UnauthorizedException('Token thiếu mã người dùng');
      }

      // Truy vấn DB để đảm bảo tài khoản chưa bị khóa (FR-02) và lấy vai trò chính xác.
      const userRecord = await this.prisma.db.orm.public.NguoiDung.where({
        maNguoiDung,
      })
        .include('vaiTro')
        .first();

      if (!userRecord) {
        throw new UnauthorizedException('Tài khoản không tồn tại');
      }
      if (userRecord.trangThai !== 'HoatDong') {
        throw new ForbiddenException(
          'Tài khoản đang bị khóa hoặc ngừng hoạt động',
        );
      }

      req.user = {
        maNguoiDung: userRecord.maNguoiDung,
        email: userRecord.email,
        hoTen: userRecord.hoTen,
        vaiTro: normalizeRoleName(
          userRecord.vaiTro?.tenVaiTro ??
            payload.vaiTro ??
            payload.tenVaiTro ??
            payload.role,
        ),
      };
      return true;
    }

    // Chế độ hỗ trợ test nhanh ở local dev bằng header x-user-id (chỉ chạy khi bật ALLOW_DEV_USER_HEADER=true).
    if (
      process.env['NODE_ENV'] !== 'production' &&
      process.env['ALLOW_DEV_USER_HEADER'] === 'true'
    ) {
      const headerUserId = req.headers['x-user-id'];
      const maNguoiDung = Number(
        Array.isArray(headerUserId) ? headerUserId[0] : headerUserId,
      );
      if (Number.isInteger(maNguoiDung) && maNguoiDung > 0) {
        const userRecord = await this.prisma.db.orm.public.NguoiDung.where({
          maNguoiDung,
        })
          .include('vaiTro')
          .first();

        if (!userRecord) {
          throw new UnauthorizedException('Tài khoản không tồn tại');
        }
        if (userRecord.trangThai !== 'HoatDong') {
          throw new ForbiddenException(
            'Tài khoản đang bị khóa hoặc ngừng hoạt động',
          );
        }

        req.user = {
          maNguoiDung: userRecord.maNguoiDung,
          email: userRecord.email,
          hoTen: userRecord.hoTen,
          vaiTro: normalizeRoleName(userRecord.vaiTro?.tenVaiTro),
        };
        return true;
      }
    }

    throw new UnauthorizedException('Vui lòng đăng nhập để tiếp tục');
  }
}
