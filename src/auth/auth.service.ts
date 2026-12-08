import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  // Đăng ký
  async register(dto: RegisterDto) {
    // 1. Kiểm tra email đã tồn tại
    const existingUser = await this.prisma.db.orm.public.NguoiDung.where({
      email: dto.email,
    }).first();

    if (existingUser) {
      throw new ConflictException('Email đã được sử dụng');
    }

    // 2. Tìm vai trò học viên
    const studentRole = await this.prisma.db.orm.public.VaiTro.where({
      tenVaiTro: 'HocVien',
    }).first();

    if (!studentRole) {
      throw new NotFoundException(
        'Không tìm thấy vai trò HocVien trong database',
      );
    }

    // 3. Hash mật khẩu
    const hashedPassword = await bcrypt.hash(dto.matKhau, 12);

    // 4. Tạo tài khoản
    const newUser = await this.prisma.db.orm.public.NguoiDung.create({
      hoTen: dto.hoTen,
      email: dto.email,
      matKhau: hashedPassword,
      maVaiTro: studentRole.maVaiTro,
    });

    // 5. Không trả mật khẩu ra ngoài
    return {
      message: 'Đăng ký tài khoản thành công',
      user: {
        maNguoiDung: newUser.maNguoiDung,
        hoTen: newUser.hoTen,
        email: newUser.email,
        maVaiTro: newUser.maVaiTro,
      },
    };
  }

  // Đăng nhập
  async login(dto: LoginDto) {
    // 1. Tìm tài khoản theo email
    const user = await this.prisma.db.orm.public.NguoiDung.where({
      email: dto.email,
    })
      .include('vaiTro')
      .first();

    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    // 2. Kiểm tra trạng thái tài khoản
    if (user.trangThai !== 'HoatDong') {
      throw new ForbiddenException('Tài khoản hiện không hoạt động');
    }

    // 3. So sánh mật khẩu
    const isPasswordValid = await bcrypt.compare(dto.matKhau, user.matKhau);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    // 4. Tạo JWT payload
    const payload = {
      sub: user.maNguoiDung,
      email: user.email,
    };

    // 5. Ký JWT
    const accessToken = await this.jwtService.signAsync(payload);

    // 6. Trả kết quả
    return {
      message: 'Đăng nhập thành công',
      access_token: accessToken,
      user: {
        maNguoiDung: user.maNguoiDung,
        hoTen: user.hoTen,
        email: user.email,
        vaiTro: user.vaiTro.tenVaiTro,
      },
    };
  }

  // Lấy thông tin người dùng từ ID trong JWT
  async validateUserById(userId: number) {
    const user = await this.prisma.db.orm.public.NguoiDung.where({
      maNguoiDung: userId,
    })
      .include('vaiTro')
      .first();

    if (!user) {
      throw new UnauthorizedException('Tài khoản không tồn tại');
    }

    if (user.trangThai !== 'HoatDong') {
      throw new ForbiddenException('Tài khoản hiện không hoạt động');
    }

    return {
      maNguoiDung: user.maNguoiDung,
      hoTen: user.hoTen,
      email: user.email,
      vaiTro: user.vaiTro.tenVaiTro,
    };
  }

  // Lấy thông tin tài khoản đang đăng nhập
  async getProfile(userId: number) {
    return this.validateUserById(userId);
  }
}
