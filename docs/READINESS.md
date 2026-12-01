# Mức sẵn sàng của MoMo Guardian

Đánh giá theo định hướng ban đầu: **trợ lý thanh toán và mua sắm có sẵn lớp chống lừa đảo chuyển khoản (APP fraud)**. Căn cứ là các test ở [TESTING.md](TESTING.md), gồm 15/15 hành trình E2E trên Chrome thật.

## Kết luận ngắn

- **Dùng được** như một web app (cài được dạng PWA) cộng tiện ích Chrome, trên dữ liệu ví mô phỏng. Mọi hành trình chính chạy đầu-cuối không lỗi: kiểm tra tin nhắn một chạm, OCR ảnh, QR, chuyển tiền qua Flow A, hỏi chi tiêu, chia hóa đơn, báo người thân, lưu bền.
- **Lớp chống lừa đảo đã đúng hướng và đủ chắc.** Các quyết định nặng (HARD_HOLD) chỉ đến từ nguồn tất định. Flow A không dùng LLM và trả kết quả trong khoảng 12 ms.
- **Phần "AI" mới đúng về kiến trúc, chưa đúng về năng lực.** Planner và Quarantined LLM đã có vai trò, schema và lớp bảo vệ, nhưng đang chạy MockLLM (luật từ khóa). Câu viết tự do lạ sẽ không được hiểu. Đây là khoảng cách lớn nhất so với một "trợ lý ảo AI".

## Đối chiếu với định hướng

| Năng lực của trợ lý thanh toán | Hiện trạng | Mức |
|---|---|---|
| Chặn chuyển tiền rủi ro trước khi tiền đi (Flow A) | SIMO/mule/fan-in/chia nhỏ/QR sai CRC, < 200 ms, không LLM | Xong (dữ liệu rủi ro là sandbox) |
| Đọc tin nhắn, ảnh, QR mà người dùng gặp (Flow B) | Một chạm dán, OCR tiếng Việt trên máy, QR, tiện ích đọc khung chat | Xong |
| Can thiệp đúng mức, không dọa | 3 mức, Calm Shield, câu hỏi tự kiểm tra, thời gian chờ, gọi/nhắn người thân | Xong |
| Hiểu lệnh tự nhiên ("chuyển cho Lan 2 lít", "cà phê tháng này bao nhiêu") | Đúng các mẫu câu có trong luật; câu lạ trả "chưa hiểu" kèm gợi ý | **Một phần: cần LLM thật** |
| Hiểu tin lừa viết kiểu mới | Luật từ khóa + heuristic dự phòng (tối đa SOFT) | **Một phần: cần LLM thật** |
| Trợ lý mua sắm (giá rao, khuyến mãi) | So giá tham chiếu, đối chiếu khuyến mãi chính thức | Xong trên dữ liệu mẫu |
| Quản lý chi tiêu (ngân sách, hóa đơn tăng, gói ít dùng) | Dashboard, cảnh báo F7 | Xong trên dữ liệu mẫu |
| Trò chuyện nhiều lượt, nhớ ngữ cảnh | Chưa có; ô lệnh là một lượt | Chưa làm |
| Chủ động nhắc trước (sắp đến hạn, chi vượt ngân sách) | Chỉ hiện trên dashboard, chưa có thông báo đẩy | Chưa làm |
| Bảo vệ ngay trên app khác ở điện thoại | Web không phủ lên app khác được; cần app Android bong bóng nổi | Chưa làm |

## Việc cần làm để thành trợ lý AI thật, theo thứ tự

1. **Gắn LLM thật** (ví dụ Gemini Flash hoặc DeepSeek, cần khóa API có trả phí) qua `LLM_PROVIDER=openai_compat`. Sau đó chạy lại eval và `npm run e2e`. Mọi lớp bảo vệ (schema, che PII, HARD chỉ từ nguồn tất định) đã sẵn sàng cho bước này.
2. **Ô lệnh thành hội thoại ngắn:** giữ 3–5 lượt gần nhất để hỏi tiếp ("còn tháng trước?"). Planner vẫn chỉ trả intent có schema.
3. **Thông báo chủ động:** PWA push cho hóa đơn sắp hạn và ngân sách sắp vượt.
4. **App Android có bong bóng nổi** để bảo vệ trên Zalo/Messenger ở điện thoại.
5. **Dữ liệu thật:** thay `SandboxRiskProvider` / `SandboxWalletProvider` bằng bản nội bộ MoMo (SIMO, NAPAS, lịch sử ví). Interface đã tách sẵn.

## Rủi ro khi demo

- Không có khóa LLM thì phải nói rõ là "chế độ luật". Nên dùng các câu mẫu trong README để demo.
- Tiện ích chưa thử trên Zalo/Messenger thật. Nên demo trên `demo-chat.html`, hoặc thử trước trên tài khoản thật.
- Dữ liệu ví và rủi ro là mô phỏng. Nhãn "Dữ liệu mô phỏng" luôn hiện để không gây hiểu nhầm.
