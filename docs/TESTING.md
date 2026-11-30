# Kiểm thử MoMo Guardian

Có bốn tầng kiểm thử. Ba tầng đầu chạy trong vài phút và không cần trình duyệt. Tầng E2E chạy app thật trong Chrome thật.

| Tầng | Lệnh | Kiểm gì | Kết quả gần nhất |
|---|---|---|---|
| Backend | `cd backend; .venv\Scripts\python.exe -m pytest -q` | Unit, property (Hypothesis), kịch bản, tài liệu | 642 pass |
| Eval pass^k | `cd backend; .venv\Scripts\python.exe -m eval.run_suite --runs 5 --k 3` | 45 kịch bản T01–T31, A01–A14, mỗi kịch bản 5 lần | pass^3 = 100% (MockLLM) |
| Web | `cd web; npx vitest --run; npx tsc --noEmit` | Component, luồng popup, dashboard, a11y | 148 pass |
| Tiện ích | `cd extension; npx vitest --run; npx tsc --noEmit` | Đọc khung chat, quét màn hình, panel kết quả | 167 pass |
| **E2E** | `cd web; npm run e2e` | 15 hành trình người dùng trên backend thật + bản build production + Chrome thật | **15/15 đạt** |

## E2E: `web/scripts/e2e.mjs`

Script tự khởi động backend thật (MockLLM, SQLite trong thư mục tạm) và `vite preview` của bản build production, điều khiển Chrome bằng `playwright-core`, rồi tắt mọi tiến trình khi xong.

Mỗi bước tự động **thất bại** nếu trang có:
- lỗi JavaScript chưa bắt hoặc `console.error`,
- phản hồi HTTP 4xx/5xx,
- bất kỳ request nào ra khỏi máy. Bước này chứng minh OCR, font và mọi tài nguyên đều chạy cục bộ.

Yêu cầu một lần:
- Google Chrome cài ở đường dẫn mặc định (hoặc đặt `CHROME_PATH`).
- `npx playwright-core install chromium`: bước tiện ích cần Chromium của Playwright, vì Chrome bản thương hiệu từ 137 trở đi không nạp tiện ích từ dòng lệnh nữa.
- `cd extension; npm run build`.
- Cổng 8000 trống (tiện ích chỉ có quyền gọi `localhost:8000`). Tắt backend dev trước khi chạy.

Báo cáo ghi ở `web/e2e-out/report.md`. Bước lỗi kèm ảnh chụp màn hình trong cùng thư mục. Thư mục này không commit.

| # | Hành trình | Điều được assert |
|---|---|---|
| 01 | Health | `store = ok` (SQLite), `audit = ok` |
| 02 | Dashboard | Có tổng chi tiêu; ô "Kịch bản demo" ẩn, hiện với `?demo=1`, ẩn lại với `?demo=0`; thẻ Lá chắn trống có lời mời |
| 03 | Một chạm "Dán & kiểm tra" với tin giả công an (clipboard thật) | HARD_HOLD, Calm Shield, link `tel:` tổng đài, link `sms:` cho người thân không chứa số tài khoản lừa, không có nút chuyển |
| 04 | Tin "đổi tài khoản" | SOFT_FRICTION, có câu hỏi gọi lại, nút "Vẫn chuyển" bị khóa trong thời gian chờ, "Tạm dừng & xác minh" hiện |
| 05 | Tin chuyển tiền thường "ck t 2 lít…" | ALLOW → "Chuyển ngay" mở màn chuyển tiền đã điền số tài khoản và 200.000đ → Flow A trả kết quả |
| 06 | Chuyển cho tài khoản mule | Flow A HARD_HOLD, thời gian máy chủ < 200 ms (đo được khoảng 12 ms), mở được "Mở chặn nhanh", không có "Chuyển ngay" |
| 07 | Ô lệnh | "chuyển 200k cho Lan" → hỏi Lan nào; "tháng này cà phê hết bao nhiêu?" → câu trả lời có số tiền |
| 08 | Ảnh chụp màn hình tin lừa | tesseract.js chạy trong Chrome, tiếng Việt, không gọi mạng; kết quả HARD_HOLD (OCR + kiểm tra khoảng 1,4 s) |
| 09 | Ảnh mã QR | VietQR hợp lệ → không HARD; QR bị sửa CRC → HARD_HOLD |
| 10 | Lưu bền | Thẻ Lá chắn đếm đủ các lần kiểm tra; tắt và bật lại backend, số vẫn giữ nguyên |
| 11 | Mất kết nối backend | Thông báo lỗi thân thiện, bấm "Thử lại" thì dashboard tải lại được |
| 12 | Responsive | Không tràn ngang ở 360/768/1280px; từ 768px popup là hộp thoại giữa màn hình |
| 13 | Bàn phím | Enter mở popup từ bong bóng, Esc đóng và trả focus về bong bóng |
| 14 | Tiện ích Chrome thật (`extension/dist`) trên `demo-chat.html` | Chạm bong bóng → "Guardian đã đọc N tin nhắn" (đọc đúng khung chat, không đọc cả trang) → HARD_HOLD, nút "Tôi sẽ xác minh trước" |

## Lỗi E2E đã tìm ra và đã sửa

Các lỗi dưới đây đều lọt qua unit test vì jsdom không có bố cục, clipboard hay tiện ích thật.

| Lỗi | Ảnh hưởng | Sửa |
|---|---|---|
| Session lưu trong `sessionStorage` (mỗi tab một session) | Cảnh báo ở tab này không bảo vệ lần chuyển ở tab khác; đóng tab là mất bộ đếm, nên lưu bền SQLite không có tác dụng | `web/src/services/session.ts` lưu `localStorage`, một session cho mỗi thiết bị |
| Bong bóng bị gỡ khỏi DOM khi popup mở | Đóng popup bằng Esc thì focus rơi về `body`, người dùng bàn phím mất vị trí | `useDialogFocus` nhận nơi trả focus dự phòng; popup chỉ định bong bóng |
| Tiện ích cần ít nhất 3 tin để nhận ra khung chat | Trên chat của người lạ chỉ có 1–2 tin (đúng kiểu lừa đảo), tiện ích đọc cả trang thay vì khung chat | Vùng `role=log`/`aria-live` chỉ cần 1 tin; vùng cuộn thường vẫn cần 3 |
| Eval đọc `.env` nên ghi vào SQLite thật | Lần eval sau mang theo dữ liệu cũ (sổ 24 giờ, risk memory) | `eval/run_suite.py` luôn chạy với kho trống |
| `demo-chat.html` thiếu favicon | Lỗi 404 trên console | Thêm `<link rel="icon">` |

## Chưa kiểm bằng tự động

- **Zalo Web và Messenger thật:** cần tài khoản thật. Bước 14 chỉ kiểm trên trang chat giả có cùng kiểu bố cục.
- **Quét màn hình bằng Alt+Shift+G:** phím tắt của trình duyệt không giả lập được bằng Playwright. Phần OCR/QR của nó dùng chung lõi đã kiểm ở bước 08–09, và có unit test riêng.
- **LLM thật:** mọi bước chạy MockLLM. Cần chạy lại eval và E2E với provider thật khi có khóa API.
- **Thiết bị di động thật:** E2E giả lập viewport điện thoại trong Chrome desktop.
