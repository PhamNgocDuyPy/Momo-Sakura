#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Please run as root: sudo bash deploy/setup_ec2.sh [optional-domain]" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
RUN_USER="${SUDO_USER:-$(whoami)}"
WEB_DEPLOY_DIR="/var/www/momo-guardian"

echo "==> App dir: ${APP_DIR} | Run user: ${RUN_USER}"

# 1. Swap 2GB (helps npm build and tesseract assets on small instances)
if ! swapon --show | grep -q '/swapfile'; then
  echo "==> Creating 2GB /swapfile..."
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
fi

# 2. System packages
echo "==> Installing base system packages..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y \
  python3-venv python3-pip curl git openssl ca-certificates gnupg zip \
  debian-keyring debian-archive-keyring apt-transport-https

# 3. Node.js 20.x (required >= 18)
NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -v | sed -E 's/^v([0-9]+).*/\1/' || echo 0)"
fi
if [[ "${NODE_MAJOR}" -lt 18 ]]; then
  echo "==> Installing Node.js 20.x..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

# 4. Caddy (official apt repository for automatic HTTPS)
if ! command -v caddy >/dev/null 2>&1; then
  echo "==> Installing Caddy..."
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi

# 5. Python virtualenv and backend dependencies
echo "==> Setting up Python virtualenv & backend dependencies..."
mkdir -p "${APP_DIR}/backend/var"
if [[ ! -d "${APP_DIR}/backend/.venv" ]]; then
  python3 -m venv "${APP_DIR}/backend/.venv"
fi
"${APP_DIR}/backend/.venv/bin/pip" install --upgrade pip
"${APP_DIR}/backend/.venv/bin/pip" install -e "${APP_DIR}/backend[dev]"

# 6. Backend .env (preserve if already created)
if [[ ! -f "${APP_DIR}/backend/.env" ]]; then
  echo "==> Writing default Bedrock configuration to backend/.env..."
  SESSION_SECRET="$(openssl rand -hex 32)"
  cat > "${APP_DIR}/backend/.env" <<EOF
LLM_PROVIDER=bedrock
BEDROCK_REGION=us-east-1
BEDROCK_MODEL_ID=us.amazon.nova-pro-v1:0
BEDROCK_MAX_TOKENS=600
LLM_TIMEOUT_MS=4000
MOCK_LLM_DELAY_MS=0

SESSION_HASH_SECRET=${SESSION_SECRET}
GUARDIAN_DEBUG=false

FIXTURES_DIR=../fixtures
SANDBOX_NOW=2026-11-30T20:00:00+07:00
AUDIT_LOG_PATH=./var/audit.jsonl
RISK_MEMORY_TTL_HOURS=24
STORE_DB_PATH=./var/guardian.db

FAN_IN_VELOCITY_THRESHOLD=10
PREFILTER_SOFT_THRESHOLD=0.85
MOMO_HOTLINE=1900545441
CORS_ORIGINS=
EOF
else
  echo "==> Keeping existing backend/.env"
fi

# 7. Build Web frontend & publish static files to /var/www/momo-guardian
echo "==> Building web frontend..."
if [[ ! -f "${APP_DIR}/web/.env" && -f "${APP_DIR}/web/.env.example" ]]; then
  cp "${APP_DIR}/web/.env.example" "${APP_DIR}/web/.env"
fi
(
  cd "${APP_DIR}/web"
  npm ci || npm install
  npm run build
)

rm -rf "${WEB_DEPLOY_DIR}"
mkdir -p "${WEB_DEPLOY_DIR}"
cp -r "${APP_DIR}/web/dist/." "${WEB_DEPLOY_DIR}/"
chmod -R a+rX "${WEB_DEPLOY_DIR}"

if [[ "${RUN_USER}" != "root" ]]; then
  chown -R "${RUN_USER}:${RUN_USER}" \
    "${APP_DIR}/backend/.venv" \
    "${APP_DIR}/backend/var" \
    "${APP_DIR}/backend/.env" \
    "${APP_DIR}/web"
fi

# 8. Resolve domain (explicit argument or <EC2_PUBLIC_IP>.sslip.io via IMDSv2)
DOMAIN="${1:-}"
if [[ -z "${DOMAIN}" ]]; then
  TOKEN="$(curl -sf -X PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 60" || true)"
  if [[ -n "${TOKEN}" ]]; then
    PUBLIC_IP="$(curl -sf -H "X-aws-ec2-metadata-token: ${TOKEN}" "http://169.254.169.254/latest/meta-data/public-ipv4" || true)"
  else
    PUBLIC_IP="$(curl -sf "http://169.254.169.254/latest/meta-data/public-ipv4" || true)"
  fi
  if [[ -z "${PUBLIC_IP}" ]]; then
    echo "Could not detect EC2 public IPv4. Pass domain manually: sudo bash deploy/setup_ec2.sh your-domain.com" >&2
    exit 1
  fi
  DOMAIN="${PUBLIC_IP}.sslip.io"
fi
echo "==> Using domain: ${DOMAIN}"

# 8b. Chrome extension package for this server, downloadable at https://<domain>/momo-guardian-extension.zip
echo "==> Building Chrome extension for https://${DOMAIN}..."
if (
  cd "${APP_DIR}/extension"
  npm ci || npm install
  GUARDIAN_PUBLIC_URL="https://${DOMAIN}" npm run build
  rm -f "${WEB_DEPLOY_DIR}/momo-guardian-extension.zip"
  (cd dist && zip -qr "${WEB_DEPLOY_DIR}/momo-guardian-extension.zip" .)
); then
  chmod a+r "${WEB_DEPLOY_DIR}/momo-guardian-extension.zip"
else
  echo "WARNING: extension package failed; the web app is unaffected." >&2
fi

# 9. Configure systemd & Caddy
sed \
  -e "s|__RUN_USER__|${RUN_USER}|g" \
  -e "s|__APP_DIR__|${APP_DIR}|g" \
  "${SCRIPT_DIR}/guardian-backend.service" > /etc/systemd/system/guardian-backend.service

sed \
  -e "s|__DOMAIN__|${DOMAIN}|g" \
  -e "s|__WEB_DIST__|${WEB_DEPLOY_DIR}|g" \
  "${SCRIPT_DIR}/Caddyfile.template" > /etc/caddy/Caddyfile

systemctl daemon-reload
systemctl enable guardian-backend
systemctl restart guardian-backend
systemctl enable caddy
systemctl restart caddy

# 10. Smoke check
echo "==> Waiting for backend health..."
HEALTH_OK=0
for _ in $(seq 1 15); do
  if curl -sf "http://127.0.0.1:8000/api/health"; then
    echo ""
    HEALTH_OK=1
    break
  fi
  sleep 1
done

if [[ "${HEALTH_OK}" -ne 1 ]]; then
  echo "Backend failed to respond on :8000. Check logs: journalctl -u guardian-backend -n 50" >&2
  exit 1
fi

echo ""
echo "================================================================"
echo "MoMo Guardian deployed!"
echo "URL        : https://${DOMAIN}"
echo "Demo page  : https://${DOMAIN}/?demo=1"
echo "Health API : https://${DOMAIN}/api/health"
echo ""
echo "Run Bedrock eval (smoke test, 1 run):"
echo "  cd ${APP_DIR}/backend && .venv/bin/python -m eval.run_suite --runs 1 --k 1"
echo "Run Bedrock eval (pass^3, 3 runs):"
echo "  cd ${APP_DIR}/backend && .venv/bin/python -m eval.run_suite --runs 3 --k 3"
echo "Logs: sudo journalctl -u guardian-backend -f"
echo "================================================================"
