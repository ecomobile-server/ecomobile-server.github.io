# Apply form → Google Sheet

Lưu thông tin Bước 1 của form ứng tuyển (họ tên, SĐT, email) và lựa chọn "Liên hệ sau" vào một Google Sheet riêng tư.

## Cài đặt (~5 phút, dùng tài khoản Google của công ty)

1. Tạo một Google Sheet mới, ví dụ đặt tên **"EPM Gen 2.1 – Ứng viên"**. Giữ Sheet ở chế độ riêng tư và chỉ chia sẻ cho người cần xem.
2. Trong Sheet, mở **Tiện ích mở rộng → Apps Script**.
3. Xoá code mặc định, dán toàn bộ nội dung `Code.gs` ở thư mục này vào, rồi bấm **Lưu**.
4. Chọn hàm `setup` ở thanh trên và bấm **Chạy**, rồi cấp quyền khi Google hỏi. Thao tác này tạo tab **Leads** có sẵn hàng tiêu đề.
5. Bấm **Triển khai → Tùy chọn triển khai mới**:
   - Loại: **Ứng dụng web**
   - Thực thi dưới dạng: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
   - Bấm **Triển khai** và sao chép **URL ứng dụng web** (dạng `https://script.google.com/macros/s/.../exec`).
6. Trên GitHub, mở repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - Name: `PUBLIC_APPLY_LEAD_ENDPOINT`
   - Value: URL vừa sao chép
7. Deploy lại site (push lên `master` hoặc chạy lại workflow).

Muốn thử ở máy local thì thêm `PUBLIC_APPLY_LEAD_ENDPOINT=<URL>` vào file `.env` rồi chạy `npm run dev`.

## Sửa script sau này

Sau khi sửa `Code.gs`, vào **Triển khai → Quản lý các lần triển khai → ✏️ → Phiên bản: Phiên bản mới → Triển khai**. Làm như vậy thì URL được giữ nguyên, không cần đổi secret.

## Bảo mật

- URL Web App là công khai vì nó nằm trong mã nguồn trang, nhưng script **chỉ ghi thêm dòng**, không bao giờ trả dữ liệu ra ngoài. Người ngoài không đọc được Sheet.
- Script kiểm tra lại mọi trường và bỏ qua yêu cầu sai định dạng hoặc quá 2 KB.
- Form có một ô ẩn để bẫy bot; yêu cầu nào điền ô này sẽ bị bỏ qua.
- Giới hạn chung là 30 lượt gửi mỗi phút. Cùng SĐT và email gửi lại trong vòng 2 phút sẽ bị bỏ qua.
- Giá trị bắt đầu bằng `=`, `+`, `-`, `@` được thêm dấu `'` ở đầu để chống chèn công thức.
- "Liên hệ sau" chỉ đánh dấu dòng khi khớp cả Lead ID lẫn SĐT.
- Đây là dữ liệu cá nhân theo Nghị định 13/2023: chỉ chia sẻ Sheet cho người phụ trách tuyển dụng.
