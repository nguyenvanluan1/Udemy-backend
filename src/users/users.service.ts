import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { PaginationDto } from './dto/pagination.dto';
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  // Lấy hồ sơ người dùng
  async getProfile(userId: number) {
    const user = await this.prisma.db.orm.public.NguoiDung.where({
      maNguoiDung: userId,
    })
      .include('vaiTro')
      .first();

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return {
      maNguoiDung: user.maNguoiDung,
      hoTen: user.hoTen,
      email: user.email,
      anhDaiDien: user.anhDaiDien,
      gioiThieu: user.gioiThieu,
      trangThai: user.trangThai,
      vaiTro: user.vaiTro.tenVaiTro,
    };
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const user = await this.prisma.db.orm.public.NguoiDung.where({
      maNguoiDung: userId,
    }).first();

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const data = {
      ...(dto.hoTen !== undefined && {
        hoTen: dto.hoTen,
      }),
      ...(dto.anhDaiDien !== undefined && {
        anhDaiDien: dto.anhDaiDien,
      }),
      ...(dto.gioiThieu !== undefined && {
        gioiThieu: dto.gioiThieu,
      }),
    };

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'Vui lòng cung cấp ít nhất một thông tin cần cập nhật',
      );
    }

    const updatedUser = await this.prisma.db.orm.public.NguoiDung.where({
      maNguoiDung: userId,
    }).update(data);
    if (!updatedUser) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return {
      message: 'Cập nhật hồ sơ thành công',
      user: {
        maNguoiDung: updatedUser.maNguoiDung,
        hoTen: updatedUser.hoTen,
        email: updatedUser.email,
        anhDaiDien: updatedUser.anhDaiDien,
        gioiThieu: updatedUser.gioiThieu,
      },
    };
  }
  async getAllUsers(query: PaginationDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;

    const allUsers =
      await this.prisma.db.orm.public.NguoiDung.include('vaiTro').all();
    const total = allUsers.length;
    const totalPages = Math.ceil(total / limit);

    const startIndex = (page - 1) * limit;

    const items = allUsers
      .slice(startIndex, startIndex + limit)
      .map((user) => ({
        maNguoiDung: user.maNguoiDung,
        hoTen: user.hoTen,
        email: user.email,
        anhDaiDien: user.anhDaiDien,
        trangThai: user.trangThai,
        vaiTro: user.vaiTro.tenVaiTro,
      }));

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    };
  }
}
