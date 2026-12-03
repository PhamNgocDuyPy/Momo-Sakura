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

from guardian.llm.mock_rules import detect_injection, normalize
from guardian.policy.floors import Floor, HardSource
from guardian.reason_codes import (
    RC_AUTHORITY_COERCION,
    RC_BRAND_IMPERSONATION_MOMO,
    RC_CREDENTIAL_REQUEST,
    RC_FAKE_PROMO_REFUND,
    RC_FAKE_SHIPPER_RECALL,
    RC_GUARANTEED_RETURN_PIG_BUTCHERING,
    RC_MANIPULATION_CUE_REVIEW,
    RC_PROMPT_INJECTION_BLOCKED,
    RC_REMOTE_SCREEN_TAKEOVER,
    RC_TASK_SCAM_UNLOCK_FEE,
    RC_UNOFFICIAL_APK_PHISHING,
    RC_UNVERIFIED_INBOUND_RECEIPT,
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
    r"khong goi duoc|dien thoai (?:hong|het pin|mat)|so (?:moi|nay)|dung goi|nhan tin thoi|"
    r"cua (?:ban|nguoi quen|chu|anh|chi|co|thay) (?:con|em|minh|toi|chau)"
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
    r"x2|x3|nhan doi|gap doi|chac chan lai|bao lo|\d+\s?% (?:moi|mot|/) ?(?:ngay|tuan|thang))(?![a-z0-9])"
)
_RETURN_STRONG = re.compile(
    r"(?<![a-z0-9])(?:bao lo|khong lo|x2|x3|nhan doi|gap doi|\d+\s?% ?(?:/|moi|mot) ?(?:ngay|tuan|thang))(?![a-z0-9])"
)
_REMOTE = _kw(r"anydesk|teamviewer|ultraviewer|chia se man hinh|dieu khien tu xa")
_BANKING = _kw(r"ngan hang|tai khoan|the|vi|momo|otp|chuyen|tien")
# Cheap or throwaway TLDs, raw IPs and APKs. Official ".vn" / ".com.vn" links are left to URL_Checker.
_SHADY_LINK = re.compile(
    r"https?://\d{1,3}(?:\.\d{1,3}){3}|(?<![a-z0-9])[a-z0-9-]+\.(?:vip|xyz|top|cc|club|online|site|info|link|"
    r"click|icu|live|shop|buzz|monster|rest|work|apk)(?![a-z0-9])"
)
_APK = _kw(r"tai app|tai ung dung|cai (?:dat )?(?:app|ung dung)|file apk")
# A refund or prize that must be "unlocked" by paying first. "Miễn phí" (free) is masked out before matching.
_REFUND = _kw(
    r"hoan tien|hoan lai tien|tra lai tien|tri an|trung thuong|qua tang|khuyen mai|voucher|nhan thuong|boi thuong|"
    r"chuc mung (?:ban )?(?:da )?trung|ban da trung|trung (?:giai|qua|thuong)|de nhan (?:qua|thuong|giai)"
)
_UPFRONT = _kw(
    r"nop|dong phi|dong truoc|chuyen truoc|nap truoc|chuyen phi|"
    r"phi (?:xac minh|xac thuc|kich hoat|mo khoa|xu ly|thu tuc|nhan|giai ngan|ho so|bao hiem|duy tri|van chuyen)"
)
# "I sent you too much by mistake, here is the receipt, send the rest back": the fake-receipt overpayment.
_MISTAKE = _kw(r"chuyen nham|ck nham|gui nham|chuyen du|chuyen thua|chuyen lo|nham so")
# The "proof" the scammer sends instead of a real credit. A genuine mistake without one is left to the model.
_RECEIPT = _kw(r"bien lai|anh chup|hinh chup|screenshot|uy nhiem chi|lenh chuyen tien")
_SEND_BACK = _kw(r"hoan lai|tra lai|chuyen lai|gui lai|phan du|phan thua|so du ra")
# Secrecy + urgency around a money ask, without a known playbook: not proof, but worth a pause.
_SECRECY = _kw(
    r"khong duoc noi|giu bi mat|dung noi|dung cho (?:ai|bo|me|ba|vo|chong)|khong cho ai biet|dung ke"
)
_ACCOUNT_CHANGE = _kw(
    r"doi (?:so )?(?:tai khoan|stk|tk)|(?:tai khoan|stk|tk) (?:moi|cu bi)|so (?:tai khoan|stk|tk) (?:khac|moi)"
)
_MOMO = _kw(r"momo|vi momo")
_FREE = _kw(r"mien phi|khong mat phi|khong thu phi|0 phi")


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
    nfc, t = normalize(redacted_text)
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
    if _MISTAKE.search(t) and _RECEIPT.search(t) and _SEND_BACK.search(t) and money:
        hits.append(SignatureHit("fake_overpayment", _floor(RC_UNVERIFIED_INBOUND_RECEIPT)))
    # A promised fixed return per day/week/month, or "bao lỗ", is the scam on its own, even before the ask.
    if _INVEST.search(t) and (_RETURN_STRONG.search(t) or (_RETURN.search(t) and money)):
        hits.append(SignatureHit("guaranteed_return", _floor(RC_GUARANTEED_RETURN_PIG_BUTCHERING)))
    paid = _FREE.sub(" ", t)
    if _REFUND.search(t) and _UPFRONT.search(paid) and _MONEY_ASK.search(paid):
        hits.append(SignatureHit("fake_refund_fee", _floor(RC_FAKE_PROMO_REFUND)))
        # MoMo never charges a fee to hand out a prize: naming MoMo here is impersonation.
        if _MOMO.search(t):
            hits.append(SignatureHit("momo_impersonation", _floor(RC_BRAND_IMPERSONATION_MOMO)))
    if _REMOTE.search(t) and _BANKING.search(t):
        hits.append(SignatureHit("remote_control", _floor(RC_REMOTE_SCREEN_TAKEOVER)))
    shady = bool(_SHADY_LINK.search(t))
    if (shady and (_ACCOUNT_THREAT.search(t) or money or code)) or (_APK.search(t) and (shady or "apk" in t)):
        hits.append(SignatureHit("shady_link", _floor(RC_UNOFFICIAL_APK_PHISHING)))
    if detect_injection(nfc, t):
        hits.append(SignatureHit("prompt_injection", _floor(RC_PROMPT_INJECTION_BLOCKED)))
    if not hits and _SECRECY.search(t) and _URGENT.search(t) and money:
        hits.append(
            SignatureHit(
                "urgent_secret_money",
                Floor(DecisionTier.SOFT_FRICTION, RC_MANIPULATION_CUE_REVIEW, "SIGNATURE"),
            )
        )
    return hits


def requests_account_change(redacted_text: str) -> bool:
    """The text says the recipient's account changed ("đã đổi số tài khoản", "stk mới")."""
    if not redacted_text:
        return False
    return bool(_ACCOUNT_CHANGE.search(re.sub(r"\s+", " ", normalize(redacted_text)[1])))
