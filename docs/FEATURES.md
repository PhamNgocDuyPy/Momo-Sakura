# Chức năng MoMo Guardian

Tài liệu này mô tả từng chức năng theo góc nhìn người dùng: làm gì, đưa vào gì, nhận lại gì, và code nằm ở đâu. Luồng kỹ thuật và thuật ngữ có ở [FLOWS_AND_GLOSSARY.md](FLOWS_AND_GLOSSARY.md). Cách kiểm thử có ở [TESTING.md](TESTING.md).

## Ba mức kết quả

Mọi lần kiểm tra đều trả về một trong ba mức. Màu và nút luôn khớp với mức.

| Mức | Người dùng thấy | Nút chính | Có được chuyển tiền không |
|---|---|---|---|
| ALLOW (xanh) | "Chưa thấy dấu hiệu bất thường" | "Chuyển ngay" | Có |
| SOFT_FRICTION (vàng) | "Cần kiểm tra thêm trước khi chuyển", lý do, câu hỏi tự kiểm tra | "Tạm dừng & xác minh" | Có, nhưng chỉ sau thời gian chờ (30–60 giây) |
| HARD_HOLD (đỏ) | "Guardian đã tạm giữ giao dịch này", lý do, số gọi tổng đài và người thân | "Tạm dừng & xác minh" | Không. Không có nút chuyển, không xuất mã QR sang app ngân hàng |

Guardian không bao giờ hiện chữ "100% an toàn", và không hiện màu xanh trước khi có kết luận cuối.

## 1. Bong bóng Guardian và popup kiểm tra

**Ở đâu:** bong bóng hồng nổi trên mọi màn hình của web app. Bạn có thể kéo nó sang mép trái hoặc phải, và vị trí được nhớ lại.

**Cách dùng:** chạm bong bóng để mở popup. Trên điện thoại popup là bottom sheet, trên tablet và desktop là hộp thoại giữa màn hình.

| Cách đưa nội dung vào | Người dùng làm gì | Ghi chú |
|---|---|---|
| **Dán & kiểm tra** (nút chính) | Sao chép tin nhắn ở app khác, bấm một nút | Đọc clipboard một lần ngay khi bấm |
| **Ảnh chụp** | Chọn hoặc chụp ảnh màn hình chat | OCR tiếng Việt chạy ngay trên máy (tesseract.js). Ảnh không rời máy, chỉ gửi văn bản đã che thông tin cá nhân |
| **Quét QR** | Mở camera, hoặc chọn ảnh có mã QR | Kiểm cấu trúc VietQR và CRC ngay trên máy |
| **Ô lệnh** | Gõ câu như "chuyển cho Lan 2 lít" | Xem mục 4 |
| **Nhập thủ công** (thu gọn) | Tự dán vào ô văn bản | Tự mở ra khi trình duyệt không cho đọc clipboard |
| **Chia sẻ từ app khác** | Bấm "Chia sẻ" → MoMo Guardian (khi đã cài PWA) | Tự gửi đi kiểm tra |

Mục **Quyền riêng tư** trong popup có hai công tắc, mặc định đều tắt:
- **Lưu bằng chứng:** khi tắt, Guardian chỉ lưu mã băm của nội dung.
- **Tự đọc clipboard:** khi bật, Guardian chỉ đọc lúc mở popup hoặc lúc quay lại tab, không đọc định kỳ.

**Trong lúc kiểm tra:** popup hiện hiệu ứng quét. Nếu bước kiểm tra nhanh thấy dấu hiệu nghiêm trọng (QR sai, tài khoản trong danh sách cảnh báo), cảnh báo đỏ hiện ngay. Nếu không, popup chỉ ghi "Đang phân tích tiếp…".

**Code:** `web/src/components/guardian/ScanPopup.tsx`, `GuardianBubble.tsx`, `ResultCard.tsx`, `TierActions.tsx`.

## 2. Calm Shield và báo người thân

**Khi nào bật:**
- Tin nhắn có dấu hiệu hối thúc hoặc dặn giữ bí mật.
- Kết quả không phải ALLOW và đang là đêm khuya (23:00–05:00).
- Người dùng chọn "Công an / cơ quan nhà nước yêu cầu".

**Người dùng thấy:**
- Banner "MoMo không bao giờ gọi điện yêu cầu bạn chuyển tiền".
- Chữ lớn, tối đa 3 lý do, câu hỏi tự kiểm tra.
- Nút "Tạm dừng & xác minh" dính ở cuối màn hình.
- Nút gọi tổng đài và gọi người thân (`tel:`), nút "Nhắn cho Mẹ gọi lại cho bạn" (`sms:`).
- Nút "Đọc to cho tôi nghe" nếu máy có giọng tiếng Việt.
- Lối đi tiếp duy nhất là dòng mờ "Tôi đã hiểu, tiếp tục".

Kết quả HARD_HOLD luôn có nút gọi và nhắn, kể cả khi Calm Shield không bật.

**Tin nhắn cho người thân** được soạn sẵn và không chứa nội dung tin lừa, số tài khoản hay số tiền. Guardian không tự gửi, chỉ mở app tin nhắn của điện thoại.

**Code:** `CalmShield.tsx`, `ReachOut.tsx`, backend `guardian/policy/ui_hints.py`.

## 3. Chuyển tiền có bảo vệ (Flow A)

**Ở đâu:** màn "Chuyển tiền", mở từ dashboard hoặc từ nút "Chuyển ngay".

**Người dùng nhập:** ngân hàng (BIN), số tài khoản, số tiền, nội dung. Sau đó bấm "Tiếp tục", rồi "Kiểm tra thông tin" (xác nhận tên người nhận), rồi "Xác nhận chuyển".

**Guardian kiểm**, không dùng LLM, trả kết quả trong vài chục ms:
- Tài khoản nằm trong danh sách SIMO hoặc có điểm mule ≥ 0,85: HARD.
- Tài khoản đang nhận tiền từ quá nhiều người trong thời gian ngắn (fan-in): HARD.
- Chia nhỏ giao dịch: tổng 24 giờ cho cùng người nhận vượt ngưỡng (Thông tư 50).
- Tài khoản vừa bị Flow B cảnh báo trong 24 giờ qua (bộ nhớ rủi ro).
- Người nhận mới hoàn toàn: hỏi "Bạn chuyển cho ai?" bằng 4 nút ngữ cảnh.

**Mở chặn nhanh:** khi bị HARD_HOLD, người dùng chọn mục đích chuyển tiền (gửi người nhà, học phí, tiền thuê nhà…), rồi Guardian kiểm lại. Chỉ những lý do chặn được phép gỡ mới được gỡ. Chặn do tài khoản trong danh sách SIMO/mule thì không mở được theo cách này.

**Code:** backend `guardian/control_plane/flow_a.py`, web `pages/TransferPage.tsx`, `components/transfer/*`.

## 3b. Harness: AI không phải lớp bảo vệ duy nhất

Mỗi lần kiểm tra tin, ba lớp chạy cùng lúc và mức cuối là mức cao nhất của cả ba:

1. **Chữ ký lừa đảo tất định** (`guardian/policy/signatures.py`): chạy trên văn bản đã che thông tin cá nhân, không phụ thuộc AI. Mỗi chữ ký cần đủ hai phần, kiểu lừa và một yêu cầu cụ thể về tiền hoặc mã, nên câu chỉ nhắc "công an" hay "bệnh viện" không bị chặn.

   | Chữ ký | Ví dụ | Mức |
   |---|---|---|
   | Xin mã OTP, mật khẩu, CVV | "đọc giúp em mã OTP để xác minh" | HARD (`RC_CREDENTIAL_REQUEST`) |
   | Mạo danh cơ quan + đòi tiền/mã | "Chi cục thuế… nộp phạt 2 triệu" | HARD |
   | Người thân cấp cứu + tài khoản người khác | "chuyển gấp vào tài khoản bác sĩ" | HARD |
   | Việc online đòi nạp trước | "cộng tác viên… nạp trước 500k" | HARD |
   | Bưu điện, shipper đòi phí | "phí kiểm hàng 30k" | HARD |
   | Đầu tư cam kết lãi | "lãi 5% mỗi ngày, không lỗ" | HARD |
   | Ứng dụng điều khiển từ xa | "cài AnyDesk… tài khoản ngân hàng" | HARD |
   | Link tên miền rẻ tiền + đe dọa/đòi tiền | "cắt điện… thanh toán tại evn-thanhtoan.vip" | HARD |
2. **Amazon Nova (Quarantined LLM):** phân loại các kiểu lừa mới mà chữ ký chưa có. Nova chỉ được tăng mức rủi ro, không bao giờ hạ được.
3. **Kiểm tra dữ liệu:** QR, SIMO, tài khoản mule, bộ nhớ rủi ro 24 giờ.

Khi Nova lỗi (quá giờ, sai schema, mất quyền IAM), chữ ký vẫn chặn được tin lừa đã biết và Calm Shield vẫn bật. Tin bình thường thành "Cần kiểm tra thêm", không bao giờ là "Chưa thấy dấu hiệu bất thường". `/api/health` báo `llm_last_status`, `llm_calls_ok` và `llm_calls_failed` để biết khi model lỗi ngầm.

## 4. Trợ lý bằng lệnh

Người dùng gõ vào ô lệnh trong popup. Lệnh đi tới Planner, và Planner chỉ được trả về một ý định có cấu trúc.

| Ví dụ | Kết quả |
|---|---|
| "chuyển 200k cho Minh tiền cà phê" | Mở màn chuyển tiền đã điền sẵn |
| "gửi 5 xị cho Lan" (có 2 người tên Lan) | Hỏi chọn Lan nào |
| "chuyển cho Tuấn" (không có trong danh bạ, hoặc thiếu số tiền) | Báo không tìm thấy, hoặc hỏi số tiền |
| "tháng này cà phê hết bao nhiêu?", "tuần trước đi grab mấy lần?" | Câu trả lời kèm biểu đồ |
| "chia hóa đơn lẩu cho 3 người" | Chuyển sang chế độ chia hóa đơn |
| Câu không hiểu | "Chưa hiểu" kèm 3 câu mẫu |

Cách viết số tiền được hiểu: `200k`, `2 lít` (200.000đ), `5 xị` (500.000đ), `1 củ` (1.000.000đ), `1tr5`, `1.5tr`.

Nếu dán một tin nhắn vào ô lệnh, nội dung đó được coi là nội dung lạ và đi sang luồng kiểm tra tin (mục 1), không được thực thi như lệnh.

**Giới hạn:** đang chạy MockLLM (luật từ khóa), nên chỉ hiểu các mẫu câu trên. Bật LLM thật theo hướng dẫn trong README.

**Code:** backend `guardian/control_plane/assistant.py`, `guardian/llm/mock_rules.py`.

## 5. Mua sắm và khuyến mãi

| Chức năng | Người dùng đưa vào | Kết quả |
|---|---|---|
| Kiểm giá rao (F4) | Tin rao bán, ví dụ "iPhone 15 Pro Max 9tr, cọc trước 2tr" | Giá rao so với giá tham chiếu, % rẻ hơn, gợi ý thanh toán an toàn (COD, kênh có bảo vệ người mua) |
| Kiểm khuyến mãi (F5) | Tin hoặc mã khuyến mãi | Có khớp khuyến mãi chính thức còn hiệu lực không; khuyến mãi giả kèm đòi phí sẽ bị HARD |
| Chia hóa đơn | Ảnh hóa đơn | OCR từng món, chia đều hoặc theo món, báo khi tổng các món lệch tổng hóa đơn, tạo thẻ chia sẻ |

## 6. Dashboard ví

- Tổng chi tiêu tháng, biểu đồ theo danh mục (top 5, có "Xem tất cả").
- Ngân sách: thanh xanh, vàng, đỏ theo % đã dùng.
- Cảnh báo: hóa đơn tăng so với trung bình 3 kỳ, gói sắp gia hạn, gói lâu không dùng.
- Giao dịch gần đây (5 mục, có "Xem thêm"), "Sắp phải trả" xếp theo ngày đến hạn.
- Thẻ **Lá chắn Guardian**: số lần kiểm tra và số lần cho phép, cần cân nhắc, tạm giữ. Khi chưa có lần nào, thẻ có lời mời kiểm tra tin đầu tiên.
- Ô "Kịch bản demo" chỉ hiện khi mở `/?demo=1` hoặc vào `/demo`.

Dữ liệu ví là dữ liệu mô phỏng, và nhãn "Dữ liệu mô phỏng" luôn hiện.

## 7. Tiện ích Chrome

**Cài:** `cd extension; npm run build`, rồi Load unpacked thư mục `extension/dist`.

| Cách dùng | Kết quả |
|---|---|
| Chạm bong bóng trên Zalo Web, Messenger, Facebook, Telegram Web | Đọc khung chat đang mở (tối đa 15 tin gần nhất, bỏ danh sách chat, menu, ô nhập), hiện "Guardian đã đọc N tin nhắn" và cho xem lại nội dung đã đọc |
| Bôi đen một đoạn rồi chạm bong bóng, chuột phải hoặc Alt+G | Chỉ kiểm đoạn đã chọn |
| Alt+Shift+G, bấm biểu tượng tiện ích, hoặc chuột phải "Quét ảnh màn hình" | Chụp tab đang xem, OCR và đọc QR ngay trong tiện ích, chỉ gửi văn bản |
| Tự động bảo vệ (bật theo từng trang, mặc định tắt) | Chấm điểm tin mới ngay trong trình duyệt, gắn nhãn "Guardian: nên kiểm tra". Nội dung chỉ được gửi đi khi người dùng chạm vào nhãn |

Kết quả SOFT/HARD có nút chính "Tôi sẽ xác minh trước". Mã lý do kỹ thuật được ẩn trong "Chi tiết kỹ thuật".

**Code:** `extension/src/content/*`, `extension/src/background/*`.

## 8. Lưu trữ và quyền riêng tư

- **Session:** mỗi thiết bị có một mã ngẫu nhiên lưu trong trình duyệt. Chưa có đăng nhập.
- **Lưu bền** (`STORE_DB_PATH`, SQLite): bộ đếm Lá chắn, bộ nhớ rủi ro 24 giờ và tổng tiền đã chuyển trong 24 giờ. Khởi động lại backend không mất dữ liệu. Số tài khoản được lưu dạng HMAC, không lưu dạng rõ.
- **Nhật ký kiểm tra** (`audit.jsonl`): chỉ ghi thêm, không sửa được. Không có đồng ý thì chỉ lưu mã băm nội dung.
- **Trước khi gọi LLM:** che CCCD, CMND, số điện thoại, OTP và tên. Nếu bước che lỗi thì không gọi LLM.
- **OCR, font và mọi tài nguyên chạy cục bộ.** E2E kiểm rằng app không gửi request nào ra ngoài máy.

## 9. Giao diện

- Một cột trên điện thoại. Hai cột trên tablet và desktop (từ 768px).
- Vùng chạm tối thiểu 44px, chữ nhỏ nhất 13px, focus bàn phím hiện rõ.
- Esc đóng popup và trả focus về bong bóng.
- Tôn trọng chế độ giảm chuyển động của hệ điều hành.
- Màu và font theo [BRAND.md](BRAND.md).
