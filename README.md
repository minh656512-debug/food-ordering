# FoodOrder VN - Website đặt món ăn trực tuyến

Đồ án nhóm.
- **Backend**: Node.js + Express 5 + Prisma + MySQL (cổng mặc định `5001`)
- **Frontend**: React 18 + Vite + Tailwind (cổng mặc định `5173`)

```text
food-ordering/
├── backend/                API server (cổng 5001)
├── frontend/               Giao diện React + Vite (cổng 5173)
├── database/               SQL schema, seed và ảnh món ăn (/database/anh)
├── scripts/                Script PowerShell chạy LAN & mở Windows Firewall
├── start-lan.bat           Khởi động nhanh website trên mạng LAN
├── setup-lan-firewall.bat  Mở cổng Windows Firewall cho mạng nội bộ (LocalSubnet)
└── postman/                Collection test API
```

---

## 1. Cài đặt nhanh

Yêu cầu: **Node.js LTS (>= 20)** và **MySQL 8 / MariaDB 10.6+**.

```bash
# 1. Tạo database + dữ liệu mẫu
cd database
mysql -u root -p < 01_schema.sql
mysql -u root -p < 02_seed.sql

# 2. Cài đặt Backend
cd ../backend
cp .env.example .env   # sửa DATABASE_URL và JWT_SECRET cho đúng máy của bạn
npm install
npx prisma generate

# 3. Cài đặt Frontend
cd ../frontend
cp .env.example .env
npm install
```

---

## 2. Chạy Website trên mạng nội bộ (LAN) để người dùng chung mạng truy cập

Máy chủ đã được cấu hình sẵn để lắng nghe trên `0.0.0.0`, dùng API same-origin (`/api/v1`) qua Vite proxy (hoặc Express SPA ở chế độ 1 cổng), và hỗ trợ CORS động cho mọi địa chỉ IPv4 mạng nội bộ (RFC1918 & `.local`).

### Bước 1: Mở Windows Firewall (chỉ cần chạy 1 lần trên máy host)

Nhấp chuột phải **`setup-lan-firewall.bat`** → **Run as administrator** (hoặc chạy PowerShell Admin):

```powershell
.\setup-lan-firewall.bat
```

Script chỉ mở cổng inbound TCP `5173` và `5001` cho **LocalSubnet** (chỉ thiết bị trong cùng mạng Wi-Fi/LAN truy cập được, không mở ra Internet công cộng).

- Để gỡ bỏ rule Firewall sau này:

```powershell
.\setup-lan-firewall.bat -Remove
```

### Bước 2: Khởi động website LAN

#### Cách A — Chế độ Dev LAN (2 cổng: Frontend `:5173` + Backend `:5001`, hỗ trợ Hot Reload)

Chạy **`start-lan.bat`** (hoặc):

```powershell
.\start-lan.bat
```

Hoặc mở 2 terminal thủ công:

```bash
# Terminal 1 (Backend)
cd backend
npm run dev

# Terminal 2 (Frontend)
cd frontend
npm run dev:lan
```

- Máy host: `http://localhost:5173`
- Điện thoại / laptop khác cùng Wi-Fi: **`http://<IP-LAN-của-máy-host>:5173`** (script tự động in đúng địa chỉ IP)

#### Cách B — Chế độ Production LAN (1 cổng duy nhất `:5001`, khuyên dùng khi chia sẻ/demo)

Build frontend và để Express phục vụ luôn cả giao diện + API + ảnh trên cổng `5001`:

```powershell
.\start-lan.bat -Mode prod
```

Hoặc chạy thủ công:

```bash
cd frontend && npm run build
cd ../backend && npm run start:lan
```

- Máy host: `http://localhost:5001`
- Thiết bị khác cùng Wi-Fi: **`http://<IP-LAN-của-máy-host>:5001`**
- Tài liệu API Swagger: `http://<IP-LAN-của-máy-host>:5001/api-docs`

---

## 3. Tài khoản mẫu

Mật khẩu chung cho tất cả tài khoản mẫu: `Password@123`

| Vai trò | Tên đăng nhập |
| --- | --- |
| Quản trị viên | `admin` |
| Khách hàng | `kh_an`, `kh_binh`, `kh_chau` |
| Người bán | `nb_hung`, `nb_lan` (đã duyệt), `nb_minh` (chờ duyệt) |

---

## 4. Biến môi trường LAN đáng chú ý

### `backend/.env`
- `HOST=0.0.0.0`: lắng nghe trên mọi card mạng (localhost + Wi-Fi/Ethernet LAN).
- `PORT=5001`: cổng backend.
- `CLIENT_URL=http://localhost:5173`: origin mặc định.
- `CLIENT_URLS=`: danh sách origin bổ sung (ngăn cách bởi dấu phẩy).
- `ALLOW_LAN_ORIGINS=true`: tự động cho phép CORS từ IPv4 LAN (`10.*`, `172.16-31.*`, `192.168.*`), `localhost`, và tên miền `.local`.
- `SERVE_FRONTEND=true` (hoặc cờ `--serve-frontend`): phục vụ bản build `frontend/dist` trực tiếp trên cổng backend.

### `frontend/.env`
- `VITE_USE_MOCK=false`: gọi API thật (`true` để dùng dữ liệu giả khi không bật MySQL/backend).
- `VITE_API_BASE_URL=/api/v1`: dùng đường dẫn tương đối same-origin để tự động chạy với mọi IP LAN mà không cần sửa `.env` khi đổi mạng Wi-Fi.
- `VITE_BACKEND_TARGET=http://127.0.0.1:5001`: địa chỉ backend nội bộ cho Vite proxy khi dev/preview.

---

## 5. Xử lý sự cố thường gặp khi dùng mạng LAN

1. **Điện thoại/máy khác quay mãi không vào được (timeout)**:
   - Chắc chắn hai thiết bị đang nối **cùng một mạng Wi-Fi / router** (không dùng 4G hoặc Wi-Fi khách).
   - Chạy **`setup-lan-firewall.bat`** (Run as administrator) để mở cổng `5173` và `5001`.
   - Kiểm tra Windows đang đặt mạng Wi-Fi ở chế độ **Private** (Riêng tư) hoặc chắc chắn rule Firewall đã tạo với `-Profile Any`.
   - Một số Wi-Fi công cộng/quán cà phê/trường học bật **AP Isolation (Client Isolation)** chặn các thiết bị nói chuyện với nhau → hãy chuyển sang hotspot điện thoại hoặc router cá nhân.
2. **Mở được web nhưng báo lỗi API / không tải được món ăn**:
   - Đảm bảo **MySQL** đang chạy ở cổng `3306` và backend không báo lỗi kết nối database.
   - Kiểm tra `http://<IP-LAN>:5173/api/v1/health` hoặc `http://<IP-LAN>:5001/api/v1/health` phải trả JSON `Food Ordering API is running`.
3. **Đổi mạng Wi-Fi bị đổi IP**:
   - Chạy lại `start-lan.bat` để xem IP mới. Vì frontend dùng `/api/v1` tương đối, bạn **không cần** sửa lại `.env` hay build lại.
4. **Thanh toán MoMo/VNPay/SePay webhook qua LAN**:
   - Callback webhook server-to-server từ cổng thanh toán bên ngoài vẫn cần URL công khai (ví dụ `ngrok`), vì bên ngoài Internet không gọi thẳng vào IP LAN `192.168.x.x` được.

---

## 6. Kiểm thử

```bash
cd backend  && npm test     # test đơn vị & tích hợp backend
cd frontend && npm test     # test giao diện (vitest, chế độ dữ liệu giả)
cd frontend && npm run build # kiểm tra build production
```
