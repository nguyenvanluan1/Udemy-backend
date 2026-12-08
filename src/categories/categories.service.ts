import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  // GET: Lấy danh sách danh mục
  async getAllCategories() {
    return await this.prisma.db.orm.public.DanhMuc.all();
  }

  // GET: Xem chi tiết danh mục
  async getCategoryById(id: number) {
    const category = await this.prisma.db.orm.public.DanhMuc.where({
      maDanhMuc: id,
    }).first();

    if (!category) {
      throw new NotFoundException('Không tìm thấy danh mục');
    }

    return category;
  }

  // POST: Thêm danh mục
  async createCategory(dto: CreateCategoryDto) {
    const existingCategory = await this.prisma.db.orm.public.DanhMuc.where({
      duongDan: dto.duongDan,
    }).first();

    if (existingCategory) {
      throw new ConflictException('Đường dẫn danh mục đã tồn tại');
    }

    const category = await this.prisma.db.orm.public.DanhMuc.create({
      tenDanhMuc: dto.tenDanhMuc,
      duongDan: dto.duongDan,
      moTa: dto.moTa,
    });

    return {
      message: 'Thêm danh mục thành công',
      category,
    };
  }

  // PUT: Cập nhật danh mục
  async updateCategory(id: number, dto: UpdateCategoryDto) {
    const category = await this.getCategoryById(id);

    if (dto.duongDan !== undefined && dto.duongDan !== category.duongDan) {
      const existingCategory = await this.prisma.db.orm.public.DanhMuc.where({
        duongDan: dto.duongDan,
      }).first();

      if (existingCategory) {
        throw new ConflictException('Đường dẫn danh mục đã tồn tại');
      }
    }

    const data = {
      ...(dto.tenDanhMuc !== undefined && { tenDanhMuc: dto.tenDanhMuc }),
      ...(dto.duongDan !== undefined && { duongDan: dto.duongDan }),
      ...(dto.moTa !== undefined && { moTa: dto.moTa }),
    };

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Vui lòng cung cấp thông tin cần cập nhật');
    }

    const updatedCategory = await this.prisma.db.orm.public.DanhMuc.where({
      maDanhMuc: id,
    }).update(data);

    return {
      message: 'Cập nhật danh mục thành công',
      category: updatedCategory,
    };
  }

  // DELETE: Xóa danh mục
  async deleteCategory(id: number) {
    const category = await this.getCategoryById(id);

    await this.prisma.db.orm.public.DanhMuc.where({ maDanhMuc: id }).delete();

    return {
      message: 'Xóa danh mục thành công',
      category,
    };
  }
}
