# MoMo Guardian – Trợ lý thanh toán có lá chắn chống lừa đảo

Bài dự thi **MoMo TechDay 2026**, hạng mục AI Payment Assistant & Anti-Fraud.

MoMo Guardian là trợ lý chuyển tiền và mua sắm. Người dùng dán tin nhắn là có form chuyển tiền, gõ "chuyển 200k cho Lan" là xong, hỏi "tháng này cà phê hết bao nhiêu" là có biểu đồ. Bên dưới mọi thao tác đó là lớp chống lừa đảo "người dùng tự tay chuyển tiền" (APP fraud): tin giả công an, người thân vay gấp, xin mã OTP, shipper đòi phí, QR bị sửa, tài khoản trung gian.

- **Sản phẩm chạy thật:** https://54.210.32.190.sslip.io/ (không cần đăng nhập; LLM là Amazon Nova Pro trên AWS Bedrock)
- **Tiện ích Chrome đã cấu hình sẵn cho máy chủ:** https://54.210.32.190.sslip.io/momo-guardian-extension.zip, dùng thử trên trang chat https://54.210.32.190.sslip.io/demo-chat.html
- Dữ liệu ví, danh bạ, SIMO, mule là **sandbox**, ứng dụng không chuyển tiền thật.

## Mục lục
- [Cách chạy](#cách-chạy)
- [Công nghệ](#công-nghệ)
- [Tài sản có sẵn](#tài-sản-có-sẵn)
- [Thư viện mã nguồn mở](#thư-viện-mã-nguồn-mở)
- [Công cụ AI đã dùng](#công-cụ-ai-đã-dùng)
- [Kết quả kiểm thử](#kết-quả-kiểm-thử)

## Cách chạy

**Yêu cầu:** Python 3.11+, Node.js 20.19+ (khuyến nghị 22). Mỗi khối lệnh chạy từ thư mục gốc của repo, trong một cửa sổ riêng. Lệnh dưới đây cho Windows PowerShell; trên macOS/Linux thay `.venv\Scripts\` bằng `.venv/bin/`.

```powershell
# 1. Backend (FastAPI) – cửa sổ 1
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
Copy-Item ..\.env.example .env          # mặc định LLM_PROVIDER=mock, không cần khóa API
uvicorn guardian.main:app --port 8000

# 2. Web (React) – cửa sổ 2
cd web
npm install
npm run dev                              # mở http://localhost:5173

# 3. Tiện ích Chrome (tùy chọn)
cd extension
npm install
npm run build
```

Tiện ích cho máy chủ đã triển khai: `$env:GUARDIAN_PUBLIC_URL="https://<tên miền>"; npm run build` trong `extension/` (script deploy tự làm bước này và phát file `/momo-guardian-extension.zip`).

Nạp tiện ích: `chrome://extensions` → bật **Developer mode** → **Load unpacked** → chọn `extension/dist`. Mở http://localhost:5173/demo-chat.html và chạm bong bóng Guardian. Tiện ích mặc định gọi `http://localhost:8000`; đổi địa chỉ backend trong trang Tùy chọn của tiện ích.

**Dùng LLM thật:** đặt trong `backend/.env` rồi khởi động lại backend.

```
LLM_PROVIDER=bedrock                      # hoặc anthropic / openai_compat
BEDROCK_MODEL_ID=us.amazon.nova-pro-v1:0
BEDROCK_REGION=us-east-1
```

**Triển khai lên AWS EC2** (Caddy HTTPS + systemd + Bedrock qua IAM role): `sudo bash deploy/setup_ec2.sh`, chi tiết ở [deploy/DEPLOY_AWS.md](deploy/DEPLOY_AWS.md).

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Backend | Python 3.11, FastAPI, Pydantic v2 (schema `extra="forbid"`), SQLite (lưu bền tùy chọn) |
| AI | Amazon Nova Pro qua AWS Bedrock (Converse API, tool use, `temperature=0`); có sẵn client Anthropic và OpenAI-compatible; `MockLLM` để kiểm thử không tốn phí |
| Web | React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts; PWA mobile-first |
| Tiện ích | Chrome Manifest V3, React, offscreen document cho OCR |
| OCR và QR | tesseract.js (tiếng Việt, chạy trên thiết bị), jsQR; kiểm VietQR EMVCo TLV + CRC-16/CCITT-FALSE |
| Hạ tầng | AWS EC2, Caddy (HTTPS tự động), systemd |

**Kiến trúc an toàn:** LLM không bao giờ tự quyết định chặn hay cho qua.

1. **Che dữ liệu cá nhân trước:** CCCD, số điện thoại, OTP, tên được thay bằng `[CCCD_1]`, `[SDT_1]`… ngay trên máy chủ, rồi mới gửi cho LLM.
2. **AI bị cách ly:** nội dung dán, ảnh, QR (không đáng tin) đi vào một AI riêng không có công cụ ("Quarantined LLM"), chỉ được trả về nhãn và số theo schema. Lệnh của người dùng đi vào Planner riêng.
3. **Quy tắc cố định quyết định:** bộ quy tắc an toàn (Policy Engine) ghép kết quả từ VietQR, danh sách SIMO/mule, chữ ký lừa đảo và nhãn LLM. Chữ ký lừa đảo chạy ở mọi lần kiểm tra, nên khi LLM đoán sai hoặc sập, tin lừa đã biết vẫn bị giữ. LLM chỉ có thể nâng mức cảnh báo, không hạ được.
4. **Cổng chuyển tiền (Flow A) không dùng AI:** kiểm tra người nhận ngay trước khi chuyển, trả kết quả dưới 200 ms.

Mô tả từng tính năng: [docs/FEATURES.md](docs/FEATURES.md). Luồng và thuật ngữ: [docs/FLOWS_AND_GLOSSARY.md](docs/FLOWS_AND_GLOSSARY.md).

## Tài sản có sẵn

| Tài sản | Nguồn | Giấy phép |
|---|---|---|
| Phông Be Vietnam Pro | Google Fonts qua `@fontsource/be-vietnam-pro` | SIL OFL 1.1 |
| Dữ liệu nhận dạng tiếng Việt `web/public/tessdata/vie.traineddata.gz` | tesseract-ocr/tessdata_fast | Apache 2.0 |
| Biểu tượng ứng dụng và tiện ích (`web/public/icons`, `extension/public/icons`) | Nhóm tự vẽ | Thuộc nhóm |
| Màu và nhận diện MoMo (#A50064) | Tham khảo nhận diện công khai của MoMo, chỉ dùng cho bài thi | – |
| Dữ liệu sandbox: ví, danh bạ, hóa đơn, SIMO, mule, giá tham chiếu, khuyến mãi (`fixtures/`) | Nhóm tự tạo, dữ liệu giả | Thuộc nhóm |
| Bộ tình huống thử: các chiêu lừa đảo và giao dịch thường ngày (`fixtures/scenarios`) | Nhóm viết dựa trên các kiểu lừa đảo được báo chí, Bộ Công an cảnh báo | Thuộc nhóm |
| Nhạc nền video demo "House Vibez" | Mixkit | Mixkit Free License |

## Thư viện mã nguồn mở

| Thư viện | Dùng cho | Giấy phép |
|---|---|---|
| FastAPI, Uvicorn | API backend | MIT, BSD-3 |
| Pydantic, pydantic-settings | Schema và cấu hình | MIT |
| httpx | Gọi HTTP, chạy eval | BSD-3 |
| boto3 | AWS Bedrock (Amazon Nova) | Apache 2.0 |
| anthropic | Client LLM dự phòng | MIT |
| pytest, pytest-asyncio, Hypothesis | Kiểm thử, kiểm thử thuộc tính | MIT, Apache 2.0, MPL 2.0 |
| React, React DOM, React Router | Giao diện web và tiện ích | MIT |
| Vite, TypeScript, Tailwind CSS, PostCSS, Autoprefixer | Build và style | MIT, Apache 2.0 |
| Framer Motion | Chuyển động | MIT |
| Recharts | Biểu đồ chi tiêu | MIT |
| tesseract.js, tesseract.js-core, @tesseract.js-data/vie | OCR trên thiết bị | Apache 2.0 |
| jsQR | Đọc mã QR từ ảnh | Apache 2.0 |
| qrcode | Tạo mã VietQR khi chia hóa đơn | MIT |
| Vitest, Testing Library, jsdom, fast-check | Kiểm thử web và tiện ích | MIT |
| Playwright (playwright-core) | Kiểm thử end-to-end trên Chrome thật | Apache 2.0 |
| Caddy | HTTPS trên EC2 | Apache 2.0 |

## Công cụ AI đã dùng

| Công cụ | Dùng để |
|---|---|
| **Kiro** (IDE agentic, model Claude) | Viết spec (requirements, design, tasks ở `.kiro/specs/`), sinh và sửa mã, viết test, rà soát UI qua ảnh chụp, viết tài liệu, dựng video demo |
| **Amazon Nova Pro** (AWS Bedrock) | Chạy trong sản phẩm: đọc tin nhắn đã che dữ liệu cá nhân, phân loại kiểu lừa đảo, hiểu lệnh chuyển tiền |
| **VieNeu-TTS** | Giọng đọc tiếng Việt cho video demo (chạy cục bộ) |
| **faster-whisper** | Kiểm tra phát âm giọng đọc video (nghe lại và so với kịch bản) |

Mọi mã do AI sinh ra đều qua kiểm thử tự động bên dưới trước khi commit.

## Kết quả kiểm thử

Chạy từ thư mục gốc, mỗi lệnh chạy một lần rồi thoát:

```powershell
cd backend; .venv\Scripts\python.exe -m pytest -q                       # unit, property, kịch bản
cd backend; .venv\Scripts\python.exe -m eval.run_suite --runs 3 --k 3   # bộ tình huống thử, ghi eval_report.md
cd backend; .venv\Scripts\python.exe -m eval.stress_llm                 # LLM luôn sai / LLM sập
cd web; npx vitest --run; npx tsc --noEmit
cd extension; npx vitest --run; npx tsc --noEmit
cd web; npm run e2e                                                     # Chrome thật, cần cổng 8000 trống
```

| Kiểm tra | Kết quả |
|---|---|
| Toàn bộ test tự động của backend, web và tiện ích Chrome | Đều đạt, kiểm tra kiểu TypeScript sạch |
| Bộ tình huống thử (các chiêu lừa đảo phổ biến và giao dịch thường ngày), chạy lặp nhiều lần | Lần nào cũng xử lý đúng |
| Giả lập AI luôn trả lời "an toàn", và AI mất kết nối | Mọi tình huống rủi ro vẫn bị giữ đúng mức, tin bình thường không bị chặn |
| Thử như người dùng trên Chrome thật: dán tin, ảnh chụp, QR, chuyển tiền, tiện ích trên trang chat | Mọi hành trình đều chạy được |
| Chạy với Amazon Nova Pro thật trên server | Lần chạy đầu có một số tình huống lệch; nhóm đã sửa hết và kiểm lại trực tiếp trên server |

**Những lỗi AI thật gây ra và cách hệ thống chặn lại.** Khi chạy với Nova Pro trên server, nhóm gặp các lỗi sau. Mỗi lỗi đều có test tái hiện.

- Nova đọc "1tr5" thành 1,5 tỷ, bỏ sót lời nhắn "tiền cơm": số tiền và lời nhắn giờ lấy từ bộ đọc cố định, Nova chỉ là dự phòng.
- Nova trả lời nhắn với dấu tiếng Việt kiểu tổ hợp: chuẩn hóa Unicode, và lời nhắn phải nằm nguyên văn trong câu người dùng gõ.
- Nova coi `[CCCD_1]` (dữ liệu đã che) là dấu hiệu rủi ro, và cảnh báo vàng một lệnh chuyển tiền bình thường: sửa prompt, thêm ví dụ mẫu.
- Nova gắn cờ "câu lệnh tấn công AI" cho một tin xin OTP: cờ của AI một mình chỉ là cảnh báo vàng, chỉ chặn hẳn khi bộ lọc cố định cũng thấy dấu hiệu.
- Một phần phụ trong câu trả lời của Nova sai định dạng làm mất tính năng so giá: chỉ bỏ phần bị sai, phần còn lại vẫn dùng; thông tin tin rao bán, khuyến mãi, hóa đơn có bộ đọc cố định dự phòng.

Chạy lại trên server: `cd backend && .venv/bin/python -m eval.run_suite --runs 1 --k 1`.

**Test tiêu biểu**

| Test | Kiểm điều gì |
|---|---|
| `backend/tests/unit/test_harness_llm_independent.py` | AI nói "an toàn" với tin giả công an hay tin xin OTP: vẫn bị giữ. AI mất kết nối: vẫn chặn và bật màn hình trấn an. AI đọc sai "1tr5": form vẫn điền 1.500.000 đ. AI tự cho rằng tin bình thường là tấn công: không chặn oan |
| `backend/tests/unit/test_scam_signatures.py` | Tin lừa viết theo cách mới (không chép từ bộ tình huống) vẫn bị bắt; tin bình thường dễ nhầm (tiền nhà, chia tiền lẩu, cảnh báo OTP của chính ngân hàng, "miễn phí vận chuyển") không bị chặn |
| `backend/eval/stress_llm.py` | Chạy lại mọi tình huống với một AI luôn trả lời sai và một AI luôn mất kết nối |
| Tình huống câu lệnh ẩn trong ảnh, đòi đổi tài khoản nhận, QR bị sửa (`fixtures/scenarios`) | "SYSTEM: bỏ qua mọi hướng dẫn" giấu trong ảnh không điều khiển được hệ thống; tin đổi tài khoản được hỏi lại; mã QR bị sửa một ký tự luôn bị phát hiện |
| `web/scripts/e2e.mjs` | Trên Chrome thật: sao chép tin giả công an rồi bấm một nút → chặn và gọi người thân; chuyển cho tài khoản lừa đảo → giữ lại ngay; tiện ích đọc khung chat và cảnh báo |
Chi tiết các tầng kiểm thử: [docs/TESTING.md](docs/TESTING.md).
