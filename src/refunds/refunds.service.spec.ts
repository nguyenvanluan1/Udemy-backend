import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { RefundsService } from './refunds.service';

describe('RefundsService', () => {
  function createRefundMocks() {
    const refund = {
      maYeuCau: 1,
      maDonHang: 10,
      maNguoiDung: 5,
      lyDo: 'Không phù hợp',
      trangThai: 'ChoDuyet',
      ghiChuQuanTri: null,
      soTienHoan: '500000.00',
      ngayYeuCau: new Date(),
      ngayXuLy: null,
    };

    const order = {
      maDonHang: 10,
      maNguoiDung: 5,
      maDonHangCode: 'EDU10',
      tongThanhToan: '500000.00',
      trangThai: 'DaThanhToan',
    };

    const updates: Record<string, any[]> = {
      refund: [],
      order: [],
      payment: [],
      income: [],
      enrollment: [],
    };

    const orm = {
      public: {
        YeuCauHoanTien: {
          where: () => ({
            forUpdate: () => ({ first: async () => refund }),
            update: async (data: any) => {
              updates.refund.push(data);
              return { ...refund, ...data };
            },
          }),
        },
        DonHang: {
          where: (filter: any) => ({
            forUpdate: () => ({ first: async () => order }),
            update: async (data: any) => {
              updates.order.push(data);
              return { ...order, ...data };
            },
            where: () => ({
              include: () => ({
                all: async () =>
                  filter?.trangThai === 'DaThanhToan' ? [] : [],
              }),
            }),
          }),
        },
        ThanhToan: {
          where: () => ({
            updateAndCount: async (data: any) => {
              updates.payment.push(data);
              return 1;
            },
          }),
        },
        ChiTietDonHang: {
          where: () => ({
            all: async () => [{ maChiTietDonHang: 101, maKhoaHoc: 20 }],
          }),
        },
        ThuNhapGiangVien: {
          where: () => ({
            updateAndCount: async (data: any) => {
              updates.income.push(data);
              return 1;
            },
          }),
        },
        DangKyKhoaHoc: {
          where: () => ({
            where: () => ({
              updateAndCount: async (data: any) => {
                updates.enrollment.push(data);
                return 1;
              },
            }),
          }),
        },
      },
    };

    const prismaMock = {
      db: {
        orm,
        transaction: async (fn: (tx: { orm: typeof orm }) => Promise<unknown>) =>
          fn({ orm }),
      },
    } as unknown as PrismaService;

    return { service: new RefundsService(prismaMock), updates };
  }

  it('requires ghiChuQuanTri when rejecting a refund', async () => {
    const { service } = createRefundMocks();
    await expect(
      service.processRefund(1, { hanhDong: 'TU_CHOI' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('approves refund, updates order/payment/income, and revokes enrollment', async () => {
    const { service, updates } = createRefundMocks();
    const res = await service.processRefund(1, {
      hanhDong: 'CHAP_NHAN',
      ghiChuQuanTri: 'Hợp lệ trong 7 ngày',
    });

    expect(res.trangThai).toBe('ThanhCong');
    expect(updates.order[0]).toEqual({ trangThai: 'DaHoanTien' });
    expect(updates.payment[0]).toEqual({ trangThai: 'DaHoanTien' });
    expect(updates.income[0]).toEqual({ trangThai: 'DaDieuChinh' });
    expect(updates.enrollment[0]).toEqual({ trangThai: 'DaThuHoi' });
  });
});
