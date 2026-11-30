# Bộ nhận diện MoMo Guardian

MoMo Guardian là tính năng nằm trong hệ sinh thái MoMo, nên giao diện dùng tông hồng MoMo và giữ cảm giác quen thuộc của ví. Guardian không dùng logo hay chữ "MoMo" dạng logo của MoMo. Dấu hiệu riêng của Guardian là hình chiếc khiên có dấu tích.

Token nằm ở [`design/tokens.ts`](../design/tokens.ts). Web và tiện ích Chrome cùng nạp file này qua `tailwind.config.ts`, nên đổi một chỗ là cả hai đổi theo.

## Người dùng và giọng nói

- Người dùng là người dùng ví phổ thông, kể cả người lớn tuổi, thường đang bị hối thúc chuyển tiền. Giao diện phải bình tĩnh và nói rõ cần làm gì tiếp theo.
- Câu chữ ngắn, chủ động, xưng "bạn". Nút ghi đúng việc sẽ xảy ra: "Dán & kiểm tra", "Tạm dừng & xác minh", "Gọi Mẹ".
- Không dọa, không dùng chữ in hoa toàn bộ, không dùng dấu chấm than. Cảnh báo nói việc đã thấy và việc nên làm.
- Không bao giờ hiện chữ "an toàn" hay màu xanh trước khi có kết luận cuối.

## Màu

| Token | Hex | Dùng cho |
|---|---|---|
| `momo` (600) | `#A50064` | Màu thương hiệu: nút chính, header, biểu tượng khiên |
| `momo-hover` (700) | `#8A0054` | Trạng thái nhấn của nút chính |
| `momo-deep` (800) | `#6E0043` | Banner Calm Shield (chữ trắng, tương phản cao) |
| `momo-tint` (100) | `#FCE8F3` | Nền biểu tượng, nền gợi ý |
| `momo-ring` (400) | `#D4489A` | Viền focus bàn phím |
| `ink` | `#22161F` | Chữ chính |
| `ink-muted` | `#5B4A57` | Chữ phụ, ngày tháng |
| `canvas` | `#F7F2F5` | Nền trang, nền khối phụ |
| `line` | `#EADFE6` | Đường kẻ, viền thẻ |
| `safe-*` | `#047857` | Chỉ cho kết quả ALLOW |
| `caution-*` | `#B45309` | Chỉ cho SOFT_FRICTION và cảnh báo vàng |
| `danger-*` | `#C4162A` | Chỉ cho HARD_HOLD và cảnh báo đỏ |

Quy tắc:
- Hồng MoMo là màu nhấn duy nhất. Một màn hình chỉ có một nút nền hồng.
- Màu tier mang nghĩa, không dùng để trang trí. Đỏ nguy hiểm là đỏ thật (`#C4162A`), đủ xa hồng MoMo để thẻ HARD không bị đọc nhầm thành "màu thương hiệu".
- Ô nhập giữ viền `slate-300` để đủ tương phản 3:1 với nền trắng.

## Chữ

- Font **Be Vietnam Pro**, thiết kế riêng cho dấu tiếng Việt. Web tự host qua `@fontsource/be-vietnam-pro` (400, 500, 600, 700), không gọi Google Fonts. Tiện ích chạy trong shadow DOM của trang khác nên dùng font hệ thống thay thế.
- Cỡ nhỏ nhất 13px (`text-xs`). Nội dung chính 16px. Calm Shield 18–20px.
- Tiêu đề viết hoa chữ đầu câu, không dùng nhãn in hoa phía trên tiêu đề.

## Hình khối

- Bo góc: thẻ 16px (`rounded-card`), nút 12px (`rounded-btn`), bottom sheet 24px (`rounded-t-sheet`).
- Vùng chạm tối thiểu 44×44px (`min-h-tap`).
- Bóng: `shadow-card` cho thẻ, `shadow-lift` (bóng hồng) chỉ cho bong bóng Guardian và nút chính nổi.
- Không lồng thẻ trong thẻ. Một khối thông tin chỉ có một viền.

## Thứ bậc hành động

| Kết quả | Nút chính | Nút phụ |
|---|---|---|
| ALLOW | "Chuyển ngay" | Mở app ngân hàng |
| SOFT_FRICTION | "Tạm dừng & xác minh" | "Vẫn chuyển sau khi xác minh", chỉ mở sau thời gian chờ |
| HARD_HOLD | "Tạm dừng & xác minh" | Gọi tổng đài, gọi người thân, "Nhắn cho … gọi lại cho bạn". Không có nút chuyển |

Thứ tự trong thẻ kết quả: kết luận, lý do, câu hỏi tự kiểm tra, rồi mới đến nút.

## Bố cục theo màn hình

- Dưới 768px: một cột, popup là bottom sheet.
- Từ 768px: khung rộng tối đa 768px (1024px từ 1024px), dashboard hai cột kiểu báo (đọc từ trên xuống từng cột), popup là hộp thoại giữa màn hình rộng 480px. Trang chuyển tiền giữ một cột rộng tối đa 576px.

## Chuyển động

- Chỉ một chuyển động chủ đạo: hiệu ứng quét khi Guardian đang kiểm tra.
- Bottom sheet trượt lên khi mở. Không thêm hiệu ứng xuất hiện cho từng thẻ.
- Tôn trọng `prefers-reduced-motion`: tắt hiệu ứng quét, sheet hiện ngay.
