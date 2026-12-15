# Tài liệu API — Thành viên 4 (Đơn hàng, Thanh toán VNPay, Mã giảm giá, Hoàn tiền, Doanh thu)

Base URL mặc định: `http://localhost:3001`  
CORS đã mở cho `http://localhost:3000` (hoặc cấu hình biến `FRONTEND_URL` trong `.env`).

## Xác thực & Phân quyền
- Các endpoint cần đăng nhập yêu cầu header:
  `Authorization: Bearer <access_token>` (lấy từ `POST /auth/login`).
- Các vai trò được chuẩn hóa tự động: `Student` / `HocVien`, `Instructor` / `GiangVien`, `Admin`.

---

## 1. Giỏ hàng (`Cart`)
| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/cart?maCode=SALE20` | Đăng nhập | Xem giỏ hàng, giá hiện tại và tổng tiền (kèm preview mã giảm giá nếu truyền `maCode`) |
| `POST` | `/cart/items` | Đăng nhập | Thêm khóa học vào giỏ: `{ "maKhoaHoc": 1 }` |
| `DELETE` | `/cart/items/:id` | Đăng nhập | Xóa item theo `maChiTietGioHang` (hoặc `maKhoaHoc`) |
| `DELETE` | `/cart/courses/:maKhoaHoc` | Đăng nhập | Xóa khóa học khỏi giỏ theo `maKhoaHoc` |
| `DELETE` | `/cart` | Đăng nhập | Xóa toàn bộ giỏ hàng |
| `GET` / `POST` | `/cart/validate` | Đăng nhập | Kiểm tra giỏ hàng trước khi thanh toán (khóa học còn bán, chưa sở hữu, coupon hợp lệ) |

---

## 2. Mã giảm giá (`Coupons`)
| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/coupons/validate` | Đăng nhập | Kiểm tra mã giảm giá: `{ "maCode": "SALE20", "maKhoaHocIds": [1, 2] }` |
| `GET` | `/coupons/available` | Public | Danh sách mã giảm giá đang còn hiệu lực và còn lượt sử dụng |
| `GET` | `/admin/coupons?page=1&limit=10&search=&dangHoatDong=true` | Admin | Danh sách mã giảm giá |
| `GET` | `/admin/coupons/:id` | Admin | Chi tiết mã giảm giá |
| `POST` | `/admin/coupons` | Admin | Tạo mã giảm giá (`maCode`, `loaiGiamGia`: `PhanTram` \| `TienMat`, `giaTriGiam`, `giamToiDa`, `donHangToiThieu`, `soLuongSuDung`, `ngayBatDau`, `ngayKetThuc`, `dangHoatDong`) |
| `PATCH` | `/admin/coupons/:id` | Admin | Cập nhật mã giảm giá |
| `DELETE` | `/admin/coupons/:id` | Admin | Xóa mã giảm giá chưa phát sinh giao dịch |

---

## 3. Đơn hàng (`Orders`)
| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/orders` | Đăng nhập | Tạo đơn hàng từ giỏ hàng (hoặc `{ "maKhoaHocIds": [1], "maCode": "SALE20" }`). Tự động cấp quyền học ngay nếu `tongThanhToan === 0`. |
| `GET` | `/orders?page=1&limit=10&trangThai=&search=` | Đăng nhập | Lịch sử đơn hàng của học viên |
| `GET` | `/orders/:id` | Đăng nhập | Chi tiết đơn hàng theo `maDonHang` |
| `GET` | `/orders/code/:code` | Đăng nhập | Chi tiết đơn hàng theo `maDonHangCode` |
| `PATCH` | `/orders/:id/cancel` | Đăng nhập | Hủy đơn hàng khi đang `ChoThanhToan` (hoàn lại lượt coupon nếu có) |
| `GET` | `/admin/orders?page=1&limit=10&trangThai=&search=` | Admin | Danh sách tất cả đơn hàng |
| `GET` | `/admin/orders/:id` | Admin | Chi tiết đơn hàng cho Admin |

---

## 4. Thanh toán VNPay & Lịch sử giao dịch (`Payments`)
| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/payments/vnpay/create` | Đăng nhập | Khởi tạo link VNPay: `{ "maDonHangCode": "EDU..." }` hoặc `{ "maDonHang": 1, "bankCode": "NCB", "locale": "vn" }`. Trả về `paymentUrl`, `urlThanhToan`, `maGiaoDich`. |
| `GET` | `/payments/vnpay/return` | Public | Callback redirect từ VNPay (chỉ kiểm tra chữ ký HMAC-SHA512 & đọc trạng thái; redirect về `FRONTEND_URL/payment/result` hoặc trả JSON nếu `?mode=json`). **Không tự cấp quyền học tại đây.** |
| `GET` | `/payments/vnpay/ipn` | Public (VNPay Server) | IPN xác thực chữ ký, kiểm tra số tiền, chống xử lý trùng (`idempotent`), cập nhật `ThanhToan = ThanhCong`, `DonHang = DaThanhToan`, tạo `DangKyKhoaHoc = DangHoc` và `ThuNhapGiangVien`. |
| `POST` | `/payments/vnpay/mock-ipn` | Đăng nhập (Dev only) | Chỉ hoạt động khi `NODE_ENV !== 'production'` và `ENABLE_VNPAY_MOCK=true` để test IPN trên localhost: `{ "maGiaoDich": "EDU...", "success": true }`. |
| `GET` | `/payments/status/:maGiaoDich` | Đăng nhập | Kiểm tra trạng thái giao dịch & đơn hàng |
| `GET` | `/payments/history?page=1&limit=10&trangThai=&congThanhToan=&search=` | Đăng nhập | Lịch sử giao dịch của học viên |
| `GET` | `/admin/payments?page=1&limit=10&trangThai=&congThanhToan=&search=` | Admin | Danh sách toàn bộ giao dịch hệ thống |

---

## 5. Hoàn tiền (`Refunds`)
| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/refunds` | Đăng nhập | Gửi yêu cầu hoàn tiền cho đơn `DaThanhToan`: `{ "maDonHang": 1, "lyDo": "..." }` |
| `GET` | `/refunds?page=1&limit=10&trangThai=` | Đăng nhập | Danh sách yêu cầu hoàn tiền của học viên |
| `GET` | `/refunds/:id` | Đăng nhập | Chi tiết yêu cầu hoàn tiền |
| `GET` | `/admin/refunds?page=1&limit=10&trangThai=` | Admin | Danh sách yêu cầu hoàn tiền cho Admin |
| `PATCH` | `/admin/refunds/:id` | Admin | Duyệt/từ chối hoàn tiền: `{ "hanhDong": "CHAP_NHAN" \| "TU_CHOI", "ghiChuQuanTri": "...", "soTienHoan": 500000 }`. Khi chấp nhận sẽ cập nhật `DonHang`, `ThanhToan`, `ThuNhapGiangVien = DaDieuChinh` và thu hồi `DangKyKhoaHoc = DaThuHoi` (giữ nguyên `TienDoBaiHoc`). |

---

## 6. Doanh thu giảng viên, Hoa hồng & Báo cáo Admin (`Earnings & Reports`)
| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/instructor/earnings?tuNgay=&denNgay=&groupBy=month&maKhoaHoc=&page=1&limit=10` | Instructor / Admin | Thống kê doanh thu, hoa hồng, thu nhập thực nhận theo thời gian, theo khóa học và danh sách giao dịch |
| `GET` | `/admin/settings/commission` | Admin | Xem tỷ lệ hoa hồng nền tảng hiện tại |
| `PATCH` | `/admin/settings/commission` | Admin | Cập nhật tỷ lệ hoa hồng: `{ "tyLeHoaHong": 30 }` |
| `GET` | `/admin/reports/revenue?tuNgay=&denNgay=&groupBy=month` | Admin | Báo cáo doanh thu tổng quan, theo ngày/tháng/năm, theo khóa học, theo giảng viên, tiền hoàn trả và hoa hồng |
| `GET` | `/admin/reports/transactions?tuNgay=&denNgay=` | Admin | Thống kê số lượng và tổng tiền giao dịch theo trạng thái và cổng thanh toán |
