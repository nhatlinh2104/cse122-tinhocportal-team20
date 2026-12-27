# TinHocPortal — Hệ thống hỗ trợ giảng dạy & học tập Tin học đại cương

Đồ án **CSE122 · Phát triển ứng dụng Web cơ bản** — Frontend nguyên mẫu nhiều vai trò, CRUD,
tương tác JavaScript, AI tùy chọn nâng cao. Dữ liệu qua **mock API (LocalStorage, seed từ `db.json`)**.

## ✨ Điểm nhấn: 4 cách truyền đạt kiến thức trực quan

| # | Cách | Màn hình | Vì sao hiệu quả |
|---|------|----------|-----------------|
| 1 | **Mô phỏng thao tác phần mềm từng bước** — giao diện Word/Excel/PowerPoint dựng bằng HTML/CSS, bấm đúng nút mới tiến bước, sai được chỉ ngay | `pages/student-practice-do.html` | Sinh viên "vừa làm vừa thấy" thay vì học chữ |
| 2 | **Hoạt ảnh hướng dẫn menu / tổ hợp phím** — hover hiện tooltip phím tắt, bấm phím tắt thật gây hiệu ứng thật | `pages/student-lesson-view.html` | Rút ngắn thời gian tìm nút, tăng tốc độ làm bài |
| 3 | **Trắc nghiệm nhanh kèm giải thích** — mỗi câu đúng/sai đều có "Vì sao" | `pages/student-quiz.html` | Vừa kiểm tra vừa củng cố kiến thức |
| 4 | **Sơ đồ tư duy chương trình học** — cây phân nhánh 7 chương, tiến độ từng nhánh | `pages/student-dashboard.html` | Định vị nhanh nhánh đã/chưa học |

## 🚀 Chạy dự án

**Cách 1 — mở trực tiếp (không cần cài gì):** mở `index.html` bằng trình duyệt
(nhờ Live Server trong VS Code càng tốt). Dữ liệu seed từ `js/seed.js` (bản sao của `db.json`) vào LocalStorage.

**Cách 2 — server tĩnh:**
```bash
python -m http.server 8080
# mở http://localhost:8080
```

**Cách 3 — JSON Server (tùy chọn, cho báo cáo):**
```bash
npx json-server --watch db.json --port 3000
```
> Nguyên mẫu hiện đọc/ghi LocalStorage qua lớp `js/api.js`. Muốn dùng JSON Server thật,
> thay thân các hàm `API.list/get/create/update/remove` bằng `fetch("http://localhost:3000/...")` —
> chữ ký hàm giữ nguyên nên các màn hình không phải sửa.

## 👤 Tài khoản demo (mật khẩu chung: `123456`)

| Vai trò | Email | Vào được |
|---------|-------|----------|
| Sinh viên | `student@tinhocportal.vn` | 5 màn hình sinh viên |
| Giảng viên | `teacher@tinhocportal.vn` | 5 màn hình giảng viên |
| Quản trị | `admin@tinhocportal.vn` | 3 màn hình quản trị |

Khách (chưa đăng nhập) dùng 3 màn hình khách. Đăng nhập sai vai trò → `403.html`.

## 🗂 Cấu trúc thư mục

```
project-root/
├── index.html                  # Trang chủ
├── db.json                     # Mock API — 11 thực thể, dữ liệu mẫu môn Tin học
├── README.md
├── docs/
│   ├── screen-list.md          # Bảng kiểm kê 25 màn hình
│   └── shots/                  # Ảnh chụp kiểm thử (desktop + mobile + dark)
├── assets/
│   └── favicon.svg             # Logo thương hiệu (các trang nhúng data-URI để chạy file://)
├── pages/                      # 16 màn hình vai trò + 8 màn hình chung
├── css/
│   ├── style.css               # Design system (bảng màu Word/Excel/PPT trên nền giấy)
│   └── responsive.css          # Breakpoints 1080 / 860 / 640
└── js/
    ├── seed.js                 # Bản sao db.json để chạy file://
    ├── api.js                  # Lớp mock API: list/get/create/update/remove + latency
    ├── main.js                 # Phiên đăng nhập, navbar, guard vai trò, toast, modal, drawer, validate
    └── modules/                # Logic từng màn hình + bộ mô phỏng sim.js
```

## 🧭 Danh sách màn hình

Xem bảng kiểm kê đầy đủ (vai trò · CRUD · trạng thái) tại [docs/screen-list.md](docs/screen-list.md).

- **Khách (3):** visitor-course-overview · visitor-practice-preview · visitor-topic-feedback
- **Sinh viên (5):** student-dashboard · student-lesson-view · student-practice-do · student-quiz · student-submission-result
- **Giảng viên (5):** teacher-dashboard · teacher-practice-manage · teacher-lesson-manage · teacher-grading · teacher-analysis
- **Quản trị (3):** admin-dashboard · admin-user-management · admin-curriculum-config
- **Chung (9):** index · login · register · forgot-password · profile · settings · notifications · 403 · 404

## 🧱 Thực thể dữ liệu (db.json)

`users` · `chapters` · `lessons` · `practices` · `submissions` · `quizzes` · `softwaretitles` · `quizAttempts`
(+ mở rộng: `feedbacks`, `notifications`, `progress`) — mỗi bản ghi có `id`, `createdAt`, `updatedAt`.

## ✅ Xuyên suốt sản phẩm

- CRUD mô phỏng nghĩa: Hủy/Lưu trữ, vô hiệu hóa thay vì xóa cứng khi có ràng buộc
- Search / filter / sort / phân trang trên các bảng nghiệp vụ
- Trạng thái **đang tải (skeleton) / rỗng / lỗi** ở mọi danh sách
- Form validation tiếng Việt (bắt buộc, email, độ dài, khoảng số, khớp mật khẩu, trùng email/mã)
- Responsive 3 mốc; navbar cố định; điều hướng theo vai trò; guard chặn sai quyền
- Giao diện sáng/tối, giảm chuyển động, mật độ bảng — trong Cài đặt
- Xuất / khôi phục `db.json` ngay trong ứng dụng

## 🎬 Kịch bản demo đề xuất (video OBS)

1. Khách: xem tổng quan → chạy demo bài thực hành mẫu → gửi góp ý chủ đề.
2. Đăng ký sinh viên mới → dashboard xem cây chương trình → học bài giảng (hover phím tắt, bấm Ctrl+S thật).
3. Thực hành "Định dạng tiêu đề báo cáo": cố tình bấm sai (được nhắc) → làm đúng 4 bước → nộp bài.
4. Làm trắc nghiệm Word → xem giải thích từng câu.
5. Đăng nhập giảng viên → chấm bài vừa nộp (điểm + phản hồi) → xem phân tích lớp.
6. Sinh viên nhận thông báo, xem điểm trong Kết quả nộp bài.
7. Quản trị: khóa một tài khoản (thử đăng nhập bị chặn) → thêm chương mới → khôi phục dữ liệu.