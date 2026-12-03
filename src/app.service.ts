import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  getHello(): string {
    return 'Hello World!';
  }

  async testReadVaiTro() {
    const roles = await this.prisma.db.orm.public.VaiTro.all();

    return {
      totalRoles: roles.length,
      items: roles,
    };
  }

  async testReadDanhMuc() {
    const categories = await this.prisma.db.orm.public.DanhMuc.where((d) =>
      d.duongDan.neq(''),
    ).all();

    return {
      count: categories.length,
      items: categories,
    };
  }
}
