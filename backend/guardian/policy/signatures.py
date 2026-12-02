"""Deterministic scam signatures: the harness layer that never depends on the LLM.

Every Flow B check runs these on the PII-redacted text, in parallel with the quarantined LLM and
whether the LLM answers, fails, times out or is skipped. A signature fires only when the text holds
BOTH a scam pattern AND a concrete ask (money, an account, or a secret code), which keeps false
positives low: mentioning "công an", "bệnh viện" or a link alone never fires.

Signatures can only add floors (raise the tier); they never lower one. The LLM keeps its role for
messages that no signature covers.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from guardian.llm.mock_rules import normalize
from guardian.policy.floors import Floor, HardSource
from guardian.reason_codes import (
    RC_AUTHORITY_COERCION,
    RC_CREDENTIAL_REQUEST,
    RC_FAKE_SHIPPER_RECALL,
    RC_GUARANTEED_RETURN_PIG_BUTCHERING,
    RC_REMOTE_SCREEN_TAKEOVER,
    RC_TASK_SCAM_UNLOCK_FEE,
    RC_UNOFFICIAL_APK_PHISHING,
    RC_URGENT_THIRD_PARTY_ACCT,
)
from guardian.schemas.enums import DecisionTier


def _kw(pattern: str) -> re.Pattern[str]:
    """Whole-word match on diacritic-folded, lower-case text."""
    return re.compile(rf"(?<![a-z0-9])(?:{pattern})(?![a-z0-9])")


# --- the "ask" half ----------------------------------------------------------------------------
_MONEY_ASK = _kw(
    r"chuyen|ck|nap|gui tien|thanh toan|dong phi|dong tien|phi|coc|dat coc|"
    r"stk|so tai khoan|so tk|vi momo|"
    r"\d+(?:[.,]\d+)?\s?(?:k|tr|trieu|nghin|ngan|cu|lit|xi|dong|vnd)"
)
_CODE_TERM = _kw(
    r"otp|ma otp|ma xac (?:thuc|nhan|minh)|ma bao mat|mat khau|mat ma|ma pin|cvv|cvc|so the|ma the|ma kich hoat"
)
_CODE_ASK = _kw(
    r"doc|gui|cung cap|nhap|nhan (?:lai|tin)|cho (?:em|anh|chi|minh|toi|ben)|dua|chup|bao|"
    r"de (?:xac (?:minh|thuc)|mo khoa|kich hoat|huy)"
)
# "Không cung cấp OTP cho bất kỳ ai" is the bank's own warning, not a request.
_CODE_NEGATION = _kw(
    r"khong (?:bao gio )?(?:duoc )?(?:cung cap|chia se|gui|doc|tiet lo)|tuyet doi khong|"
    r"dung (?:cung cap|chia se|gui|doc)"
)

# --- the "scam pattern" half -------------------------------------------------------------------
_AUTHORITY = _kw(
    r"cong an|canh sat|co quan dieu tra|can bo dieu tra|vien kiem sat|toa an|lenh bat|truy na|vneid|"
    r"dinh danh muc 2|bo cong an|cuc thue|chi cuc thue|co quan thue"
)
_COERCION = _kw(
    r"xac minh|dieu tra|lien quan|ho so|phong toa|rua tien|duong day|khoi to|bat giam|"
    r"khong duoc (?:noi|tiet lo|chia se)|giu bi mat|tam giu|chung minh|kiem tra tai khoan"
)
_ACCOUNT_THREAT = _kw(
    r"(?:bi |se bi )?khoa (?:the|tai khoan|vi|tk)|dong bang|tam ngung|cat dien|cat nuoc|qua han|"
    r"ngung dich vu|bi phat|vi pham"
)
_EMERGENCY = _kw(r"cap cuu|tai nan|benh vien|phong mo|bi bat|bi tam giu|nhap vien|vien phi")
_URGENT = _kw(r"gap|ngay|lien|khan cap|nhanh len|ngay lap tuc")
# The relative asks to pay SOMEONE ELSE, or cannot be called back: the deepfake/impostor tell.
_THIRD_PARTY = _kw(
    r"(?:tai khoan|stk|tk)(?: cua)? (?:bac si|y ta|ban|nguoi|chu|anh|chi|ke toan|benh vien|ben)|"
    r"khong goi duoc|dien thoai (?:hong|het pin|mat)|so (?:moi|nay)|dung goi|nhan tin thoi"
)
_TASK = _kw(
    r"viec lam online|cong tac vien|ctv|lam nhiem vu|nhiem vu|tha tim|chot don|hoa hong|"
    r"kiem tien tai nha|viec nhe luong cao"
)
_TASK_PAY = _kw(r"nap|nap truoc|phi|mo khoa|kich hoat|dong truoc|chuyen truoc")
_SHIPPER = _kw(r"shipper|giao hang|buu ta|buu dien|buu pham|kien hang|nguoi giao")
_SHIPPER_FEE = _kw(
    r"thu hoi|hoan don|phi (?:ship|giao) lai|phi kiem hang|phi luu kho|phi hai quan|phi thong quan|phi kiem"
)
_INVEST = _kw(r"dau tu|san giao dich|forex|coin|tien ao|chung khoan|crypto|usdt")
_RETURN = re.compile(
    r"(?<![a-z0-9])(?:cam ket|bao lai|khong lo|loi nhuan \d+|lai \d+|\d+\s?% ?(?:/|moi|mot) ?(?:ngay|tuan|thang)|"
    r"x2|x3|nhan doi|gap doi|chac chan lai)(?![a-z0-9])"
)
_REMOTE = _kw(r"anydesk|teamviewer|ultraviewer|chia se man hinh|dieu khien tu xa")
_BANKING = _kw(r"ngan hang|tai khoan|the|vi|momo|otp|chuyen|tien")
# Cheap or throwaway TLDs, raw IPs and APKs. Official ".vn" / ".com.vn" links are left to URL_Checker.
_SHADY_LINK = re.compile(
    r"https?://\d{1,3}(?:\.\d{1,3}){3}|(?<![a-z0-9])[a-z0-9-]+\.(?:vip|xyz|top|cc|club|online|site|info|link|"
    r"click|icu|live|shop|buzz|monster|rest|work|apk)(?![a-z0-9])"
)
_APK = _kw(r"tai app|tai ung dung|cai (?:dat )?(?:app|ung dung)|file apk")


@dataclass(frozen=True)
class SignatureHit:
    name: str
    floor: Floor


def _floor(code: str) -> Floor:
    return Floor(DecisionTier.HARD_HOLD, code, "SIGNATURE", HardSource.SCAM_SIGNATURE)


def scan(redacted_text: str) -> list[SignatureHit]:
    """All signatures that match ``redacted_text`` (empty when the text is benign or empty)."""
    if not redacted_text or not redacted_text.strip():
        return []
    _, t = normalize(redacted_text)
    t = re.sub(r"\s+", " ", t)
    hits: list[SignatureHit] = []
    money = bool(_MONEY_ASK.search(t))
    code = bool(_CODE_TERM.search(t))

    if code and _CODE_ASK.search(t) and not _CODE_NEGATION.search(t):
        hits.append(SignatureHit("credential_request", _floor(RC_CREDENTIAL_REQUEST)))
    if _AUTHORITY.search(t) and _COERCION.search(t) and (money or code):
        hits.append(SignatureHit("authority_coercion", _floor(RC_AUTHORITY_COERCION)))
    if _EMERGENCY.search(t) and _URGENT.search(t) and money and _THIRD_PARTY.search(t):
        hits.append(SignatureHit("relative_emergency", _floor(RC_URGENT_THIRD_PARTY_ACCT)))
    if _TASK.search(t) and _TASK_PAY.search(t) and money:
        hits.append(SignatureHit("task_scam", _floor(RC_TASK_SCAM_UNLOCK_FEE)))
    if _SHIPPER.search(t) and _SHIPPER_FEE.search(t) and money:
        hits.append(SignatureHit("fake_shipper_fee", _floor(RC_FAKE_SHIPPER_RECALL)))
    if _INVEST.search(t) and _RETURN.search(t) and money:
        hits.append(SignatureHit("guaranteed_return", _floor(RC_GUARANTEED_RETURN_PIG_BUTCHERING)))
    if _REMOTE.search(t) and _BANKING.search(t):
        hits.append(SignatureHit("remote_control", _floor(RC_REMOTE_SCREEN_TAKEOVER)))
    shady = bool(_SHADY_LINK.search(t))
    if (shady and (_ACCOUNT_THREAT.search(t) or money or code)) or (_APK.search(t) and (shady or "apk" in t)):
        hits.append(SignatureHit("shady_link", _floor(RC_UNOFFICIAL_APK_PHISHING)))
    return hits
