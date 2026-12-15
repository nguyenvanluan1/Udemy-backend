import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionService } from '../commission/commission.service';
import { getPagination } from '../common/dto/pagination-query.dto';
import {
  roundMoney,
  toDecimalString,
  toNumber,
} from '../common/utils/money.util';
import type { CreateVnpayPaymentDto } from './dto/create-vnpay-payment.dto';
import type { QueryPaymentDto } from './dto/query-payment.dto';

type VnpayParams = Record<string, string>;

/**
 * Service xử lý Thanh toán VNPay, xác thực IPN, kích hoạt quyền học và ghi nhận doanh thu
 * (Payments & VNPay - Thành viên 4, FR-28 đến FR-33).
 *
 * Nguyên tắc bảo mật quan trọng:
 * - Return URL (/payments/vnpay/return) chỉ kiểm tra chữ ký và đọc trạng thái để hiển thị UI, KHÔNG cấp quyền học (FR-30).
 * - IPN (/payments/vnpay/ipn) mới là nguồn xác nhận chính thức: kiểm tra HMAC-SHA512, kiểm tra số tiền,
 *   khóa bản ghi trong transaction để chống xử lý trùng lặp (idempotency - BR-14),
 *   rồi mới cập nhật DonHang = DaThanhToan, tạo DangKyKhoaHoc = DangHoc và tính ThuNhapGiangVien.
 */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionService: CommissionService,
  ) {}

  /** Đọc cấu hình VNPay từ biến môi trường (.env). */
  private getConfig() {
    const tmnCode = process.env['VNPAY_TMN_CODE'];
    const hashSecret = process.env['VNPAY_HASH_SECRET'];
    const paymentUrl =
      process.env['VNPAY_URL'] ??
      'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
    const port = process.env['PORT'] ?? '3001';
    const returnUrl =
      process.env['VNPAY_RETURN_URL'] ??
      `http://localhost:${port}/payments/vnpay/return`;

    if (!tmnCode || !hashSecret) {
      throw new InternalServerErrorException(
        'Chưa cấu hình đầy đủ thông tin VNPay (VNPAY_TMN_CODE, VNPAY_HASH_SECRET) trong file .env',
      );
    }

    return { tmnCode, hashSecret, paymentUrl, returnUrl };
  }

  /** Encode tham số theo chuẩn urlencode của VNPay (chuyển khoảng trắng %20 thành dấu +). */
  private encodeVnpValue(value: string): string {
    return encodeURIComponent(value).replace(/%20/g, '+');
  }

  /** Định dạng thời gian yyyyMMddHHmmss theo múi giờ Việt Nam (Asia/Ho_Chi_Minh) đúng yêu cầu VNPay. */
  private formatDate(date: Date): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);

    const values = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );

    return (
      values['year'] +
      values['month'] +
      values['day'] +
      values['hour'] +
      values['minute'] +
      values['second']
    );
  }

  /**
   * Ký tập tham số vnp_* bằng thuật toán HMAC-SHA512.
   * Các tham số được sắp xếp theo thứ tự alphabet và encode giống hệt query string gửi đi.
   */
  signVnpayParams(params: VnpayParams, secret: string): string {
    const signData = Object.keys(params)
      .filter((key) => params[key] !== undefined && params[key] !== '')
      .sort()
      .map((key) => `${this.encodeVnpValue(key)}=${this.encodeVnpValue(params[key])}`)
      .join('&');

    return createHmac('sha512', secret)
      .update(signData, 'utf8')
      .digest('hex');
  }

  /** Lọc và chuẩn hóa các tham số vnp_* từ query callback (loại bỏ vnp_SecureHash và vnp_SecureHashType). */
  private normalizeParams(query: Record<string, unknown>): VnpayParams {
    const params: VnpayParams = {};

    for (const [key, value] of Object.entries(query)) {
      if (!key.startsWith('vnp_')) continue;
      if (key === 'vnp_SecureHash' || key === 'vnp_SecureHashType') {
        continue;
      }

      if (typeof value === 'string' && value !== '') {
        params[key] = value;
      } else if (
        Array.isArray(value) &&
        typeof value[0] === 'string' &&
        value[0] !== ''
      ) {
        params[key] = value[0];
      }
    }

    return params;
  }

  /** Xác thực chữ ký vnp_SecureHash từ VNPay bằng timingSafeEqual để chống giả mạo callback. */
  verifySignature(query: Record<string, unknown>): boolean {
    const { hashSecret } = this.getConfig();
    const receivedHashRaw = query['vnp_SecureHash'];

    if (typeof receivedHashRaw !== 'string' || !receivedHashRaw) {
      return false;
    }

    const receivedHash = receivedHashRaw.toLowerCase();
    const params = this.normalizeParams(query);
    const calculatedHash = this.signVnpayParams(params, hashSecret).toLowerCase();

    if (
      receivedHash.length !== calculatedHash.length ||
      !/^[0-9a-f]+$/.test(receivedHash)
    ) {
      return false;
    }

    return timingSafeEqual(
      Buffer.from(receivedHash, 'hex'),
      Buffer.from(calculatedHash, 'hex'),
    );
  }

  /** Chuẩn hóa bản ghi ThanhToan (và thông tin DonHang đính kèm) trả về cho Frontend. */
  private serializePayment(payment: any) {
    return {
      maThanhToan: payment.maThanhToan,
      maDonHang: payment.maDonHang,
      congThanhToan: payment.congThanhToan,
      maGiaoDich: payment.maGiaoDich,
      maThamChieuNhaCungCap: payment.maThamChieuNhaCungCap,
      soTien: toNumber(payment.soTien),
      donViTienTe: payment.donViTienTe,
      trangThai: payment.trangThai,
      ngayThanhToan: payment.ngayThanhToan,
      ngayTao: payment.ngayTao,
      ...(payment.donHang
        ? {
            donHang: {
              maDonHang: payment.donHang.maDonHang,
              maDonHangCode: payment.donHang.maDonHangCode,
              maNguoiDung: payment.donHang.maNguoiDung,
              tongTienGoc: toNumber(payment.donHang.tongTienGoc),
              soTienGiam: toNumber(payment.donHang.soTienGiam),
              tongThanhToan: toNumber(payment.donHang.tongThanhToan),
              trangThai: payment.donHang.trangThai,
              ngayTao: payment.donHang.ngayTao,
              ...(payment.donHang.nguoiDung
                ? { nguoiDung: payment.donHang.nguoiDung }
                : {}),
              ...(Array.isArray(payment.donHang.chiTietDonHang)
                ? {
                    chiTietDonHang: payment.donHang.chiTietDonHang.map(
                      (ct: any) => ({
                        maChiTietDonHang: ct.maChiTietDonHang,
                        maKhoaHoc: ct.maKhoaHoc,
                        tenKhoaHocTaiThoiDiemMua: ct.tenKhoaHocTaiThoiDiemMua,
                        thanhTien: toNumber(ct.thanhTien),
                      }),
                    ),
                  }
                : {}),
            },
          }
        : {}),
    };
  }

  /**
   * Khởi tạo giao dịch thanh toán VNPay cho một đơn hàng đang ChoThanhToan (FR-29):
   * - Kiểm tra đơn hàng thuộc đúng học viên và có số tiền > 0.
   * - Hủy các giao dịch ChoXuLy cũ (nếu người dùng quay lại thanh toán lại).
   * - Tạo bản ghi ThanhToan mới và sinh URL VNPay kèm chữ ký HMAC-SHA512.
   */
  async createVnpayPayment(
    maNguoiDung: number,
    dto: CreateVnpayPaymentDto,
    ipAddress: string,
  ) {
    if (!dto.maDonHang && !dto.maDonHangCode) {
      throw new BadRequestException(
        'Vui lòng cung cấp maDonHang hoặc maDonHangCode',
      );
    }

    const config = this.getConfig();

    const order = dto.maDonHang
      ? await this.prisma.db.orm.public.DonHang.first({
          maDonHang: dto.maDonHang,
        })
      : await this.prisma.db.orm.public.DonHang.where({
          maDonHangCode: dto.maDonHangCode!,
        }).first();

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    if (order.maNguoiDung !== maNguoiDung) {
      throw new ForbiddenException('Bạn không có quyền thanh toán đơn hàng này');
    }

    if (order.trangThai !== 'ChoThanhToan') {
      throw new BadRequestException(
        `Đơn hàng đang ở trạng thái ${order.trangThai}, không thể thanh toán`,
      );
    }

    const amount = roundMoney(toNumber(order.tongThanhToan));
    if (amount <= 0) {
      throw new BadRequestException('Số tiền thanh toán phải lớn hơn 0');
    }

    // VNPay yêu cầu vnp_Amount tính theo đơn vị xu (nhân 100 so với VNĐ).
    const vnpAmount = Math.round(amount * 100);
    if (!Number.isSafeInteger(vnpAmount)) {
      throw new BadRequestException('Số tiền thanh toán vượt giới hạn hợp lệ');
    }

    const txnRef = `EDU${Date.now()}${randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date();
    const expireDate = new Date(now.getTime() + 15 * 60 * 1000);

    // Hủy các giao dịch ChoXuLy cũ của đơn hàng này để người dùng có thể thanh toán lại sạch sẽ.
    await this.prisma.db.orm.public.ThanhToan.where({
      maDonHang: order.maDonHang,
      trangThai: 'ChoXuLy',
    }).updateAndCount({
      trangThai: 'DaHuy',
    });

    const payment = await this.prisma.db.orm.public.ThanhToan.create({
      maDonHang: order.maDonHang,
      congThanhToan: 'VNPAY',
      maGiaoDich: txnRef,
      soTien: toDecimalString(amount),
      donViTienTe: 'VND',
      trangThai: 'ChoXuLy',
    });

    const params: VnpayParams = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: config.tmnCode,
      vnp_Amount: String(vnpAmount),
      vnp_CurrCode: 'VND',
      vnp_Locale: dto.locale ?? 'vn',
      vnp_OrderInfo: `Thanh toan don hang ${order.maDonHangCode}`,
      vnp_OrderType: 'other',
      vnp_ReturnUrl: config.returnUrl,
      vnp_TxnRef: txnRef,
      vnp_IpAddr: ipAddress || '127.0.0.1',
      vnp_CreateDate: this.formatDate(now),
      vnp_ExpireDate: this.formatDate(expireDate),
    };

    if (dto.bankCode) {
      params['vnp_BankCode'] = dto.bankCode;
    }

    const signature = this.signVnpayParams(params, config.hashSecret);

    const encodedQuery = Object.keys(params)
      .sort()
      .map(
        (key) => `${this.encodeVnpValue(key)}=${this.encodeVnpValue(params[key])}`,
      )
      .join('&');

    const paymentUrl = `${config.paymentUrl}?${encodedQuery}&vnp_SecureHash=${signature}`;

    return {
      maThanhToan: payment.maThanhToan,
      maGiaoDich: txnRef,
      maDonHang: order.maDonHang,
      maDonHangCode: order.maDonHangCode,
      soTien: amount,
      paymentUrl,
      urlThanhToan: paymentUrl,
    };
  }

  /**
   * Xử lý URL chuyển hướng về từ cổng VNPay (GET /payments/vnpay/return):
   * Chỉ kiểm tra chữ ký + đọc trạng thái đơn hàng để redirect sang Frontend hoặc trả JSON.
   * Tuyệt đối KHÔNG cập nhật đơn hàng hay cấp quyền học tại đây (FR-30, BR-12).
   */
  async handleVnpayReturn(query: Record<string, unknown>) {
    const validSignature = this.verifySignature(query);
    const params = this.normalizeParams(query);

    const txnRef = params['vnp_TxnRef'] ?? '';
    const responseCode = params['vnp_ResponseCode'] ?? '';
    const transactionStatus = params['vnp_TransactionStatus'] ?? '';
    const amount = Number(params['vnp_Amount']) / 100;

    let status: 'success' | 'failed' | 'invalid_signature' = validSignature
      ? 'failed'
      : 'invalid_signature';
    let orderCode = '';
    let maDonHang: number | null = null;
    let trangThaiThanhToan: string | null = null;
    let trangThaiDonHang: string | null = null;
    let soTien = Number.isFinite(amount) ? roundMoney(amount) : 0;

    if (validSignature && txnRef && Number.isFinite(amount)) {
      const payment = await this.prisma.db.orm.public.ThanhToan.where({
        maGiaoDich: txnRef,
        congThanhToan: 'VNPAY',
      })
        .include('donHang')
        .first();

      if (
        payment &&
        roundMoney(toNumber(payment.soTien)) === roundMoney(amount)
      ) {
        trangThaiThanhToan = payment.trangThai;
        soTien = roundMoney(toNumber(payment.soTien));
        if (payment.donHang) {
          maDonHang = payment.donHang.maDonHang;
          orderCode = payment.donHang.maDonHangCode;
          trangThaiDonHang = payment.donHang.trangThai;
        }

        if (responseCode === '00' && transactionStatus === '00') {
          status = 'success';
        }
      }
    }

    const frontendUrl = process.env['FRONTEND_URL'];
    const wantJson = query['mode'] === 'json';

    // Nếu đã cấu hình FRONTEND_URL thì chuyển hướng trình duyệt sang trang kết quả trên Next.js.
    if (frontendUrl && !wantJson) {
      const redirectUrl = new URL('/payment/result', frontendUrl);
      redirectUrl.searchParams.set('status', status);
      if (orderCode) redirectUrl.searchParams.set('orderCode', orderCode);
      if (txnRef) redirectUrl.searchParams.set('txnRef', txnRef);
      if (responseCode) redirectUrl.searchParams.set('code', responseCode);

      return { redirectUrl: redirectUrl.toString() };
    }

    return {
      verified: validSignature,
      success: status === 'success',
      status,
      responseCode,
      maGiaoDich: txnRef || null,
      maDonHang,
      maDonHangCode: orderCode || null,
      soTien,
      trangThaiThanhToan,
      trangThaiDonHang,
      message:
        status === 'invalid_signature'
          ? 'Chữ ký VNPay không hợp lệ'
          : status === 'success'
            ? 'Thanh toán thành công'
            : 'Thanh toán không thành công hoặc đã bị hủy',
    };
  }

  /**
   * Xử lý IPN (Instant Payment Notification) từ máy chủ VNPay (FR-30, FR-31, FR-32):
   * 1. Xác thực chữ ký HMAC-SHA512 (sai -> 97).
   * 2. Kiểm tra tồn tại giao dịch (không thấy -> 01) và khớp số tiền (lệch -> 04).
   * 3. Kiểm tra idempotency: giao dịch đã xử lý rồi thì trả về RspCode '02', không cấp quyền trùng (BR-14).
   * 4. Trong DB transaction: khóa ThanhToan & DonHang (FOR UPDATE):
   *    - Thành công ('00'): cập nhật ThanhToan -> ThanhCong, DonHang -> DaThanhToan,
   *      tạo DangKyKhoaHoc = DangHoc (hoặc mở lại nếu từng DaThuHoi),
   *      và ghi nhận ThuNhapGiangVien theo tỷ lệ hoa hồng hiện tại.
   *    - Thất bại/Hủy: cập nhật ThanhToan -> DaHuy (mã 24) hoặc ThatBai, KHÔNG cấp quyền học (AC-10).
   */
  async handleVnpayIpn(query: Record<string, unknown>) {
    try {
      if (!this.verifySignature(query)) {
        return {
          RspCode: '97',
          Message: 'Invalid signature',
        };
      }

      const params = this.normalizeParams(query);
      const txnRef = params['vnp_TxnRef'];
      const amount = Number(params['vnp_Amount']) / 100;
      const responseCode = params['vnp_ResponseCode'];
      const transactionStatus = params['vnp_TransactionStatus'];
      const transactionNo = params['vnp_TransactionNo'] ?? null;

      if (!txnRef || !Number.isFinite(amount) || !responseCode) {
        return {
          RspCode: '99',
          Message: 'Invalid request',
        };
      }

      const payment = await this.prisma.db.orm.public.ThanhToan.where({
        maGiaoDich: txnRef,
        congThanhToan: 'VNPAY',
      }).first();

      if (!payment) {
        return {
          RspCode: '01',
          Message: 'Order not found',
        };
      }

      if (roundMoney(toNumber(payment.soTien)) !== roundMoney(amount)) {
        return {
          RspCode: '04',
          Message: 'Invalid amount',
        };
      }

      if (payment.trangThai !== 'ChoXuLy') {
        return {
          RspCode: '02',
          Message: 'Order already confirmed',
        };
      }

      const isSuccess = responseCode === '00' && transactionStatus === '00';

      let alreadyConfirmed = false;

      await this.prisma.db.transaction(async (tx) => {
        const currentPayment = await tx.orm.public.ThanhToan.where({
          maThanhToan: payment.maThanhToan,
        })
          .forUpdate()
          .first();

        if (!currentPayment) {
          throw new NotFoundException('Không tìm thấy giao dịch');
        }

        // Kiểm tra lại bên trong transaction sau khi lock để chặn race condition khi 2 IPN đến cùng lúc.
        if (currentPayment.trangThai !== 'ChoXuLy') {
          alreadyConfirmed = true;
          return;
        }

        const order = await tx.orm.public.DonHang.where({
          maDonHang: payment.maDonHang,
        })
          .forUpdate()
          .first();

        if (!order) {
          throw new NotFoundException('Không tìm thấy đơn hàng');
        }

        if (roundMoney(toNumber(order.tongThanhToan)) !== roundMoney(amount)) {
          throw new BadRequestException('Số tiền đơn hàng không khớp');
        }

        // Giao dịch thất bại hoặc khách hủy: giữ nguyên đơn hàng ở ChoThanhToan để cho phép thử thanh toán lại.
        if (!isSuccess) {
          await tx.orm.public.ThanhToan.where({
            maThanhToan: payment.maThanhToan,
          }).update({
            trangThai: responseCode === '24' ? 'DaHuy' : 'ThatBai',
            maThamChieuNhaCungCap: transactionNo,
          });
          return;
        }

        if (order.trangThai !== 'ChoThanhToan') {
          throw new ConflictException(
            'Đơn hàng không còn ở trạng thái chờ thanh toán',
          );
        }

        const now = new Date();

        await tx.orm.public.ThanhToan.where({
          maThanhToan: payment.maThanhToan,
        }).update({
          trangThai: 'ThanhCong',
          maThamChieuNhaCungCap: transactionNo,
          ngayThanhToan: now,
        });

        await tx.orm.public.DonHang.where({
          maDonHang: order.maDonHang,
        }).update({
          trangThai: 'DaThanhToan',
        });

        // Cấp quyền học (DangKyKhoaHoc) và ghi nhận ThuNhapGiangVien cho từng khóa học trong đơn.
        const details = await tx.orm.public.ChiTietDonHang.where({
          maDonHang: order.maDonHang,
        }).all();

        const commissionRate = this.commissionService.getCommissionRate();

        for (const detail of details) {
          const enrollment = await tx.orm.public.DangKyKhoaHoc.where({
            maNguoiDung: order.maNguoiDung,
            maKhoaHoc: detail.maKhoaHoc,
          })
            .forUpdate()
            .first();

          if (enrollment) {
            // Nếu học viên từng hoàn tiền (DaThuHoi) rồi mua lại thì mở lại quyền học.
            if (enrollment.trangThai === 'DaThuHoi') {
              await tx.orm.public.DangKyKhoaHoc.where({
                maDangKy: enrollment.maDangKy,
              }).update({
                trangThai: 'DangHoc',
                ngayDangKy: now,
                ngayHoanThanh: null,
              });
            }
          } else {
            await tx.orm.public.DangKyKhoaHoc.create({
              maNguoiDung: order.maNguoiDung,
              maKhoaHoc: detail.maKhoaHoc,
              trangThai: 'DangHoc',
            });
          }

          // Ghi nhận hoa hồng & thu nhập thực nhận của giảng viên tại thời điểm giao dịch (BR-17).
          const existingIncome =
            await tx.orm.public.ThuNhapGiangVien.where({
              maChiTietDonHang: detail.maChiTietDonHang,
            }).first();

          if (!existingIncome) {
            const split = this.commissionService.calculateSplit(
              toNumber(detail.thanhTien),
              commissionRate,
            );

            await tx.orm.public.ThuNhapGiangVien.create({
              maChiTietDonHang: detail.maChiTietDonHang,
              maGiangVien: detail.maGiangVien,
              doanhThuGoc: toDecimalString(split.doanhThuGoc),
              tyLeHoaHong: toDecimalString(split.tyLeHoaHong),
              tienHoaHong: toDecimalString(split.tienHoaHong),
              thuNhapThucNhan: toDecimalString(split.thuNhapThucNhan),
              trangThai: 'DaGhiNhan',
            });
          }
        }
      });

      if (alreadyConfirmed) {
        return {
          RspCode: '02',
          Message: 'Order already confirmed',
        };
      }

      return {
        RspCode: '00',
        Message: 'Confirm Success',
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        return { RspCode: '01', Message: 'Order not found' };
      }
      if (error instanceof ConflictException) {
        return { RspCode: '02', Message: 'Order already confirmed' };
      }
      if (error instanceof BadRequestException) {
        return { RspCode: '04', Message: 'Invalid amount or order status' };
      }
      return {
        RspCode: '99',
        Message: 'Unknown error',
      };
    }
  }

  /**
   * Hỗ trợ test IPN trên localhost khi VNPay Sandbox không thể gọi tới localhost.
   * Tự tạo bộ tham số VNPay hợp lệ, ký bằng VNPAY_HASH_SECRET và đi qua chính luồng handleVnpayIpn().
   * Chỉ hoạt động khi NODE_ENV !== 'production' và ENABLE_VNPAY_MOCK === 'true'.
   */
  async simulateVnpayIpnForDev(
    maNguoiDung: number,
    maGiaoDich: string,
    success: boolean = true,
  ) {
    if (
      process.env['NODE_ENV'] === 'production' ||
      process.env['ENABLE_VNPAY_MOCK'] !== 'true'
    ) {
      throw new ForbiddenException(
        'Mock IPN chỉ được bật trong môi trường dev với ENABLE_VNPAY_MOCK=true',
      );
    }

    const { tmnCode, hashSecret } = this.getConfig();
    const payment = await this.prisma.db.orm.public.ThanhToan.where({
      maGiaoDich,
    })
      .include('donHang')
      .first();

    if (!payment) {
      throw new NotFoundException('Không tìm thấy giao dịch');
    }
    if (payment.donHang?.maNguoiDung !== maNguoiDung) {
      throw new ForbiddenException('Bạn không có quyền thao tác giao dịch này');
    }

    const params: VnpayParams = {
      vnp_TmnCode: tmnCode,
      vnp_Amount: String(Math.round(toNumber(payment.soTien) * 100)),
      vnp_BankCode: 'NCB',
      vnp_BankTranNo: `VNP${Date.now()}`,
      vnp_CardType: 'ATM',
      vnp_OrderInfo: `Thanh toan don hang ${payment.donHang?.maDonHangCode ?? ''}`,
      vnp_PayDate: this.formatDate(new Date()),
      vnp_ResponseCode: success ? '00' : '24',
      vnp_TransactionNo: String(Math.floor(10000000 + Math.random() * 89999999)),
      vnp_TransactionStatus: success ? '00' : '02',
      vnp_TxnRef: maGiaoDich,
    };

    const secureHash = this.signVnpayParams(params, hashSecret);
    return this.handleVnpayIpn({ ...params, vnp_SecureHash: secureHash });
  }

  /** Tra cứu trạng thái một giao dịch thanh toán theo maGiaoDich (cho trang kết quả Frontend polling). */
  async getPaymentStatus(
    maNguoiDung: number,
    role: string,
    maGiaoDich: string,
  ) {
    const payment = await this.prisma.db.orm.public.ThanhToan.where({
      maGiaoDich,
    })
      .include('donHang', (d) => d.include('chiTietDonHang'))
      .first();

    if (!payment) {
      throw new NotFoundException('Không tìm thấy giao dịch');
    }

    if (payment.donHang?.maNguoiDung !== maNguoiDung && role !== 'Admin') {
      throw new ForbiddenException('Bạn không có quyền xem giao dịch này');
    }

    return this.serializePayment(payment);
  }

  /** Học viên xem lịch sử giao dịch thanh toán của bản thân (FR-33). */
  async getMyPaymentHistory(maNguoiDung: number, query: QueryPaymentDto) {
    const { page, limit, offset } = getPagination(query);

    const userOrders = await this.prisma.db.orm.public.DonHang.where({
      maNguoiDung,
    })
      .select('maDonHang')
      .all();

    const orderIds = userOrders.map((o) => o.maDonHang);
    if (orderIds.length === 0) {
      return {
        items: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    let collection = this.prisma.db.orm.public.ThanhToan.where((t) =>
      t.maDonHang.in(orderIds),
    );

    if (query.trangThai) {
      collection = collection.where({ trangThai: query.trangThai });
    }
    if (query.congThanhToan) {
      collection = collection.where({ congThanhToan: query.congThanhToan });
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      collection = collection.where((t) => t.maGiaoDich.ilike(pattern));
    }

    const [{ total }, payments] = await Promise.all([
      collection.aggregate((agg) => ({ total: agg.count() })),
      collection
        .include('donHang', (d) => d.include('chiTietDonHang'))
        .orderBy((t) => t.ngayTao.desc())
        .limit(limit)
        .offset(offset)
        .all(),
    ]);

    return {
      items: payments.map((p) => this.serializePayment(p)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /** Admin xem danh sách toàn bộ giao dịch thanh toán trên hệ thống. */
  async getAllPaymentsAdmin(query: QueryPaymentDto) {
    const { page, limit, offset } = getPagination(query);

    let collection = this.prisma.db.orm.public.ThanhToan;

    if (query.trangThai) {
      collection = collection.where({ trangThai: query.trangThai });
    }
    if (query.congThanhToan) {
      collection = collection.where({ congThanhToan: query.congThanhToan });
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      collection = collection.where((t) => t.maGiaoDich.ilike(pattern));
    }

    const [{ total }, payments] = await Promise.all([
      collection.aggregate((agg) => ({ total: agg.count() })),
      collection
        .include('donHang', (d) =>
          d.include('nguoiDung', (u) =>
            u.select('maNguoiDung', 'hoTen', 'email'),
          ),
        )
        .orderBy((t) => t.ngayTao.desc())
        .limit(limit)
        .offset(offset)
        .all(),
    ]);

    return {
      items: payments.map((p) => this.serializePayment(p)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
