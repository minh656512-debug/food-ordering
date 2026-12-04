# API module Tài khoản và Cửa hàng - giai đoạn 3 (BE1)

Tiền tố `/api/v1`. Phản hồi chung: `{ success, message, data }` hoặc `{ success: false, message, errorCode }`.
Chi tiết request/response xem Swagger tại `/api-docs` (nhóm Admin - Seller, Admin - Account, Seller - Shop).

| Use case | Endpoint | Quyền |
| --- | --- | --- |
| Danh sách người bán chờ duyệt | `GET /admin/sellers/pending?page=&limit=` | Admin |
| Duyệt người bán | `PATCH /admin/sellers/{sellerId}/approve` | Admin |
| Từ chối người bán | `PATCH /admin/sellers/{sellerId}/reject` body `{ "reason": "..." }` | Admin |
| Danh sách tài khoản | `GET /admin/accounts?role=&status=&keyword=&page=&limit=` | Admin |
| Khóa tài khoản | `PATCH /admin/accounts/{id}/lock` | Admin |
| Mở khóa tài khoản | `PATCH /admin/accounts/{id}/unlock` | Admin |
| Xem cửa hàng của tôi | `GET /seller/shop` | Người bán |
| Sửa thông tin cửa hàng | `PUT /seller/shop` | Người bán (cửa hàng đã duyệt) |
| Mở / đóng cửa | `PATCH /seller/shop/status` body `{ "status": "OPEN" \| "CLOSED" }` | Người bán (cửa hàng đã duyệt) |

## Quy tắc

- **Duyệt**: cửa hàng `PENDING_APPROVAL -> OPEN`, tài khoản `PENDING_APPROVAL -> ACTIVE` (một transaction).
- **Từ chối**: cửa hàng `-> REJECTED` kèm `rejectReason`. Tài khoản giữ `PENDING_APPROVAL` để người bán đăng nhập, xem lý do và gọi lại `POST /shops` đăng ký lại.
- **Khóa**: chỉ khóa tài khoản `ACTIVE`; admin không tự khóa mình (`CANNOT_LOCK_SELF`). Tài khoản bị khóa không đăng nhập được (`ACCOUNT_LOCKED`) và token cũ trả 401 `ACCOUNT_LOCKED` ở mọi API.
- **Cửa hàng `CLOSED`**: không hiện ở danh sách công khai, không đặt hàng được (`SHOP_CLOSED`), nhưng người bán vẫn xử lý được đơn đang có.
- **Tích điểm**: `customerService.awardLoyaltyPoints(customerId, totalAmount, tx)` (BE3 gọi trong transaction hoàn tất đơn). 1 điểm / 10.000đ, làm tròn xuống; tỉ lệ đổi ở `account/loyalty.rules.js`. Điểm hiển thị qua `GET /customers/me` (`loyaltyPoints`).

## Mã lỗi mới

| HTTP | errorCode | Khi nào |
| --- | --- | --- |
| 400 | CANNOT_LOCK_SELF | Admin khóa chính mình |
| 401 | ACCOUNT_LOCKED | Dùng token của tài khoản đã bị khóa |
| 403 | SHOP_NOT_APPROVED | Sửa / mở cửa khi cửa hàng chưa duyệt hoặc bị từ chối |
| 404 | SELLER_NOT_FOUND, ACCOUNT_NOT_FOUND, SHOP_NOT_FOUND | Không tìm thấy |
| 409 | SHOP_NOT_SUBMITTED, SHOP_NOT_PENDING | Duyệt / từ chối khi chưa có shop hoặc shop không chờ duyệt |
| 409 | ACCOUNT_ALREADY_LOCKED, ACCOUNT_NOT_LOCKED, ACCOUNT_NOT_ACTIVE | Khóa / mở khóa sai trạng thái |
