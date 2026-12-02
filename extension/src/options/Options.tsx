import { useEffect, useState } from "react";
import { DEFAULT_BACKEND_URL, DEFAULT_WEB_URL, getSettings, normalizeUrl, saveUrls } from "../shared/settings";
import { getAutoProtectMap, normalizeHost, onAutoProtectChange, setAutoProtect } from "../shared/autoProtect";
import { hasScanPermission, removeScanPermission, requestScanPermission } from "../shared/scanPermission";
import { checkHealth } from "./health";

type Notice = { kind: "ok" | "error"; text: string } | null;

/** Asks Chrome for access to a non-default backend origin (needs a user gesture). */
async function ensureHostPermission(backendUrl: string): Promise<void> {
  const origin = `${new URL(backendUrl).origin}/*`;
  if (origin === `${new URL(DEFAULT_BACKEND_URL).origin}/*`) return; // granted in the manifest
  try {
    await chrome.permissions.request({ origins: [origin] });
  } catch {
    // Not granted: the connection test below reports the failure.
  }
}

const FIELD =
  "mt-1 min-h-touch w-full rounded-btn border border-slate-300 bg-white px-3 py-2 text-base text-ink";
const CARD = "mt-6 rounded-card border border-line bg-white p-4 shadow-sm";

export default function Options() {
  const [backend, setBackend] = useState(DEFAULT_BACKEND_URL);
  const [web, setWeb] = useState(DEFAULT_WEB_URL);
  const [sessionId, setSessionId] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [hosts, setHosts] = useState<string[]>([]);
  const [newHost, setNewHost] = useState("");
  const [scanAllowed, setScanAllowed] = useState<boolean | null>(null);
  const [scanNotice, setScanNotice] = useState<Notice>(null);

  useEffect(() => {
    void getAutoProtectMap().then((m) => setHosts(Object.keys(m).sort()));
    return onAutoProtectChange((m) => setHosts(Object.keys(m).sort()));
  }, []);
  useEffect(() => {
    void hasScanPermission().then(setScanAllowed);
  }, []);
  useEffect(() => {
    void getSettings().then((s) => {
      setBackend(s.backendUrl);
      setWeb(s.webUrl);
      setSessionId(s.sessionId);
    });
  }, []);

  const addHost = async (): Promise<void> => {
    const h = normalizeHost(newHost);
    if (!h) {
      setNotice({ kind: "error", text: "Tên miền không hợp lệ. Ví dụ: chat.zalo.me" });
      return;
    }
    await setAutoProtect(h, true);
    setHosts((prev) => Array.from(new Set([...prev, h])).sort());
    setNewHost("");
  };
  const removeHost = async (h: string): Promise<void> => {
    await setAutoProtect(h, false);
    setHosts((prev) => prev.filter((x) => x !== h));
  };
  const save = async (): Promise<void> => {
    const b = normalizeUrl(backend);
    if (b) await ensureHostPermission(b);
    try {
      await saveUrls(backend, web);
      setBackend(b ?? backend);
      setWeb(normalizeUrl(web) ?? web);
      setNotice({ kind: "ok", text: "Đã lưu cài đặt." });
    } catch (e) {
      setNotice({ kind: "error", text: e instanceof Error ? e.message : "Không lưu được cài đặt." });
    }
  };
  const test = async (): Promise<void> => {
    const b = normalizeUrl(backend);
    if (!b) {
      setNotice({ kind: "error", text: "Địa chỉ backend không hợp lệ." });
      return;
    }
    setBusy(true);
    setNotice(null);
    await ensureHostPermission(b);
    const result = await checkHealth(b);
    setNotice({ kind: result.ok ? "ok" : "error", text: result.message });
    setBusy(false);
  };
  const grantScan = async (): Promise<void> => {
    const granted = await requestScanPermission();
    setScanAllowed(granted);
    setScanNotice(
      granted
        ? { kind: "ok", text: "Đã cấp quyền. Nút \"Quét ảnh màn hình\" trong trang đã dùng được." }
        : { kind: "error", text: "Chưa được cấp quyền. Bạn vẫn quét được bằng Alt+Shift+G hoặc chuột phải." },
    );
  };
  const revokeScan = async (): Promise<void> => {
    await removeScanPermission();
    setScanAllowed(await hasScanPermission());
    setScanNotice({ kind: "ok", text: "Đã thu hồi quyền. Phím tắt và menu chuột phải vẫn dùng được." });
  };

  return (
    <main className="mx-auto max-w-xl p-6 text-ink">
      <header className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-btn bg-momo text-xl font-bold text-white">
          M
        </span>
        <div>
          <h1 className="text-2xl font-bold leading-tight text-momo">MoMo Guardian</h1>
          <p className="text-base text-ink-muted">Cài đặt tiện ích Chrome</p>
        </div>
      </header>

      <section className={CARD} aria-labelledby="opt-connect">
        <h2 id="opt-connect" className="text-lg font-semibold">
          Kết nối
        </h2>
        <p className="mt-1 text-base text-ink-muted">Địa chỉ backend và ứng dụng web mà tiện ích sử dụng.</p>
        <label className="mt-4 block text-base font-medium">
          Địa chỉ backend
          <input
            className={FIELD}
            value={backend}
            onChange={(e) => setBackend(e.target.value)}
            placeholder={DEFAULT_BACKEND_URL}
            inputMode="url"
          />
        </label>
        <label className="mt-4 block text-base font-medium">
          Địa chỉ ứng dụng web
          <input
            className={FIELD}
            value={web}
            onChange={(e) => setWeb(e.target.value)}
            placeholder={DEFAULT_WEB_URL}
            inputMode="url"
          />
        </label>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void save()} className="g-btn-primary sm:w-auto">
            Lưu
          </button>
          <button type="button" disabled={busy} onClick={() => void test()} className="g-btn-secondary disabled:opacity-60 sm:w-auto">
            Kiểm tra kết nối
          </button>
        </div>
        {notice && (
          <p
            role="status"
            data-testid="options-notice"
            className={`mt-4 rounded-btn border px-3 py-2 text-base ${
              notice.kind === "ok"
                ? "border-safe-line bg-safe-bg text-safe-text"
                : "border-danger-line bg-danger-bg text-danger-text"
            }`}
          >
            {notice.text}
          </p>
        )}
      </section>

      <section className={CARD} data-testid="scan-permission-section" aria-labelledby="opt-scan">
        <h2 id="opt-scan" className="text-lg font-semibold">
          Quét ảnh màn hình
        </h2>
        <p className="mt-1 text-base text-ink-muted">
          Guardian chụp phần màn hình đang hiển thị, rồi đọc chữ và mã QR ngay trên máy bạn. Ảnh chụp không bao giờ rời
          khỏi máy. Chỉ chữ hoặc nội dung mã QR đọc được mới được gửi tới backend để kiểm tra.
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-base text-ink-muted">
          <li>
            Luôn dùng được, không cần cấp thêm quyền: nhấn <strong>Alt+Shift+G</strong>, bấm chuột phải vào trang rồi
            chọn &quot;Quét ảnh màn hình bằng MoMo Guardian&quot;, hoặc bấm biểu tượng tiện ích trên thanh công cụ.
          </li>
          <li>
            Nút &quot;Quét ảnh màn hình&quot; cạnh bong bóng trong trang cần thêm quyền xem và chụp mọi trang web. Chrome
            chỉ cho chụp khi bạn bấm biểu tượng, menu hoặc phím tắt, còn bấm bên trong trang thì chưa đủ.
          </li>
        </ul>
        <p className="mt-3 text-base font-medium" data-testid="scan-permission-status" role="status">
          {scanAllowed === null
            ? "Đang kiểm tra quyền…"
            : scanAllowed
              ? "Nút trong trang: đã được phép chụp màn hình."
              : "Nút trong trang: chưa được cấp quyền."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {scanAllowed ? (
            <button type="button" onClick={() => void revokeScan()} data-testid="scan-permission-revoke" className="g-btn-secondary sm:w-auto">
              Thu hồi quyền
            </button>
          ) : (
            <button type="button" onClick={() => void grantScan()} data-testid="scan-permission-grant" className="g-btn-primary sm:w-auto">
              Cấp quyền cho nút trong trang
            </button>
          )}
        </div>
        {scanNotice && (
          <p
            role="status"
            data-testid="scan-permission-notice"
            className={`mt-3 rounded-btn border px-3 py-2 text-base ${
              scanNotice.kind === "ok"
                ? "border-safe-line bg-safe-bg text-safe-text"
                : "border-caution-line bg-caution-bg text-caution-text"
            }`}
          >
            {scanNotice.text}
          </p>
        )}
      </section>

      <section className={CARD} data-testid="auto-protect-section" aria-labelledby="opt-auto">
        <h2 id="opt-auto" className="text-lg font-semibold">
          Tự động bảo vệ
        </h2>
        <p className="mt-1 text-base text-ink-muted">
          Mặc định tắt. Khi bật cho một trang, tiện ích chấm điểm tin nhắn mới ngay trong trình duyệt (không gửi gì ra
          mạng) và gắn nhãn &quot;Guardian: nên kiểm tra&quot; cạnh tin đáng ngờ. Chỉ khi bạn bấm nhãn, tin đó mới được
          gửi đi kiểm tra. Nhãn không phải là kết luận.
        </p>
        <ul className="mt-3 space-y-2" data-testid="auto-protect-list">
          {hosts.length === 0 && <li className="text-base text-ink-muted">Chưa bật cho trang nào.</li>}
          {hosts.map((h) => (
            <li
              key={h}
              className="flex items-center justify-between gap-3 rounded-btn border border-line bg-canvas px-3 py-1 text-base"
            >
              <span>
                {h}: <strong>Bật</strong>
              </span>
              <button type="button" onClick={() => void removeHost(h)} className="g-btn-secondary w-auto">
                Tắt
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <input
            className={FIELD}
            aria-label="Tên miền cần bật Tự động bảo vệ"
            value={newHost}
            onChange={(e) => setNewHost(e.target.value)}
            placeholder="chat.zalo.me"
          />
          <button type="button" onClick={() => void addHost()} className="g-btn-primary mt-1 w-auto shrink-0">
            Bật
          </button>
        </div>
      </section>

      <p className="mt-6 break-all text-sm text-ink-muted">Mã phiên: {sessionId || "…"}</p>
    </main>
  );
}
