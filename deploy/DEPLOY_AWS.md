# Hướng dẫn Deploy MoMo Guardian lên AWS EC2 + Amazon Bedrock

Hướng dẫn này dùng tài nguyên tài khoản AWS Sandbox được cấp:
- **VPC / Region chạy EC2:** `us-east-1` (N. Virginia) — nằm cùng region với Bedrock nên độ trễ thấp và chi phí EC2 rẻ hơn ~25% so với Singapore.
- **IAM Instance Profile:** `hackathon-bedrock-ec2` (backend tự xin quyền gọi Bedrock qua Role, không cần API key).
- **HTTPS tự động:** Caddy + tên miền miễn phí `<IP-EC2>.sslip.io` (bắt buộc có HTTPS để nút *"Dán & kiểm tra"* đọc Clipboard hoạt động trên trình duyệt).

---

## 1. Tạo máy ảo EC2 trên AWS Console

1. Đăng nhập AWS Console (IAM User), đổi Region góc trên bên phải sang **US East (N. Virginia) `us-east-1`**.
2. Vào dịch vụ **EC2** → **Instances** → **Launch instances**.
3. Điền các thông số sau:
   - **Name:** `momo-guardian`
   - **OS Image (AMI):** `Ubuntu Server 24.04 LTS (HVM), SSD Volume Type` (64-bit x86)
   - **Instance type:** `t3.small` *(2 vCPU, 2 GB RAM — chạy mượt FastAPI + build web; chi phí ~$0.0208/giờ ≈ $6 trong 12 ngày)*
   - **Key pair:** chọn hoặc **Create new key pair** (tải file `.pem` về máy để SSH)
   - **Network settings → Edit:**
     - **VPC:** VPC mặc định ở `us-east-1`
     - **Auto-assign public IP:** `Enable`
     - **Security group rules (mở 3 cổng):**
       - `SSH (22)` — Source: `My IP` (hoặc `0.0.0.0/0` nếu IP mạng hay đổi)
       - `HTTP (80)` — Source: `0.0.0.0/0` *(bắt buộc để Let's Encrypt/Caddy xác thực SSL)*
       - `HTTPS (443)` — Source: `0.0.0.0/0`
   - **Configure storage:** `20 GiB` `gp3`
   - **Advanced details → IAM instance profile:** chọn **`hackathon-bedrock-ec2`** *(rất quan trọng — thiếu bước này backend sẽ không gọi được Bedrock)*.
4. Bấm **Launch instance**, chờ trạng thái `Running`, ghi lại **Public IPv4 address**.

---

## 2. Đưa source code lên EC2 và chạy cài đặt 1 lệnh

Từ máy Windows (hoặc nếu bạn đẩy code lên Git private/public của nhóm thì `git clone` trực tiếp trên EC2):

### Cách A: Clone từ Git (khuyên dùng nếu đã push code lên GitHub/GitLab)
SSH vào EC2:
```powershell
ssh -i "C:\duong-dan\toi\key.pem" ubuntu@<PUBLIC_IP>
```
Trên EC2:
```bash
git clone <URL_REPO_CUA_BAN> ~/momo-guardian
cd ~/momo-guardian
sudo bash deploy/setup_ec2.sh
```

### Cách B: Copy trực tiếp từ máy Windows (bỏ qua `.venv`, `node_modules`, `.git`)
```powershell
# Trên Windows PowerShell tại thư mục gốc repo
tar --exclude=".git" --exclude="*.pem" --exclude="*.pdf" --exclude="*.tar.gz" --exclude="backend/.env" --exclude="web/.env" --exclude="backend/.venv" --exclude="backend/var" --exclude="web/node_modules" --exclude="web/dist" --exclude="extension/node_modules" -czf "$env:TEMP\momo-guardian.tar.gz" .
scp -i "<duong-dan-toi-key.pem>" "$env:TEMP\momo-guardian.tar.gz" ubuntu@<PUBLIC_IP>:~/momo-guardian.tar.gz
```
Sau đó SSH vào EC2 và chạy:
```bash
mkdir -p ~/momo-guardian && tar -xzf ~/momo-guardian.tar.gz -C ~/momo-guardian
cd ~/momo-guardian
sudo bash deploy/setup_ec2.sh
```

> Script `setup_ec2.sh` sẽ tự động: tạo 2 GB swap, cài Python + Node 20 + Caddy, tạo `backend/.venv`, cấu hình `backend/.env` dùng Bedrock (`us.amazon.nova-pro-v1:0`), build `web/dist`, mở dịch vụ nền `systemd` và cấp chứng chỉ HTTPS cho `https://<PUBLIC_IP>.sslip.io`.

---

## 3. Kiểm tra sau khi deploy

1. Mở trình duyệt vào:
   - `https://<PUBLIC_IP>.sslip.io` — giao diện chính (dùng gửi BGK)
   - `https://<PUBLIC_IP>.sslip.io/?demo=1` — hiện thêm bảng kịch bản demo trên Dashboard
   - `https://<PUBLIC_IP>.sslip.io/api/health` — kiểm tra `status: "ok"`, `llm_provider: "bedrock"`, `llm_model: "us.amazon.nova-pro-v1:0"`
2. Thử dán 1 tin nhắn tự do (không có trong từ khóa mẫu), ví dụ: *"Anh bên bưu điện gọi giao kiện hàng, em chuyển trước 30k phí kiểm hàng vào stk 1903777888999 Techcombank nhé"* → xác nhận LLM thật phân loại đúng.

---

## 4. Chạy bộ Eval 45 kịch bản với Bedrock thật

Chạy trên EC2 để kiểm tra độ ổn định trước khi nộp:

```bash
# Lần 1: chạy nhanh 1 lượt / kịch bản để kiểm tra
cd ~/momo-guardian/backend
.venv/bin/python -m eval.run_suite --runs 1 --k 1

# Lần 2: chạy pass^3 (3 lượt / kịch bản)
.venv/bin/python -m eval.run_suite --runs 3 --k 3
```
Báo cáo chi tiết được ghi vào `~/momo-guardian/eval_report.md`.

---

## 5. Đổi model Bedrock hoặc cập nhật code

- **Đổi giữa Amazon Nova Pro và Nova Lite** *(IAM Role `hackathon-bedrock-ec2` mở quyền cho dòng Amazon Nova)*: sửa `BEDROCK_MODEL_ID` trong `~/momo-guardian/backend/.env`:
  - Amazon Nova Pro (thông minh hơn, khuyến nghị cho chấm bài): `us.amazon.nova-pro-v1:0`
  - Amazon Nova Lite (rẻ hơn ~13 lần): `us.amazon.nova-lite-v1:0`
  Sau đó khởi động lại backend:
  ```bash
  sudo systemctl restart guardian-backend
  ```
- **Xem log realtime khi debug:**
  ```bash
  sudo journalctl -u guardian-backend -f
  ```
- **Cập nhật sau khi sửa code:**
  ```bash
  cd ~/momo-guardian && git pull
  sudo bash deploy/setup_ec2.sh
  ```

---

## 6. Ước tính chi phí trong gói $20 (từ 02/12 đến 13/12)

| Hạng mục | Ước tính |
|---|---|
| `t3.small` chạy 24/7 trong 12 ngày (`us-east-1`) | ~$6.00 |
| 20 GB EBS `gp3` + 1 Public IPv4 (12 ngày) | ~$2.10 |
| Bedrock Amazon Nova Pro (test + eval pass^3 + BGK chấm bài) | ~$0.50 – $1.50 |
| **Tổng dự kiến** | **~$9 – $10 / $20** |

> Lưu ý: Nếu gán Public IP động mặc định, **không Stop/Start lại EC2 sau khi đã nộp link** (vì IP công cộng sẽ đổi, làm đổi domain `<IP>.sslip.io`). Gói $20 đủ để bật máy 24/7 liên tục đến hết vòng chung kết 11/12.
