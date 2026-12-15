"""Bangla, Banglish, and English assignment notice parser with strict citation validation.

Gemini (when explicitly enabled and configured) only assists with extracting structured JSON.
Every non-null field MUST cite an exact source line index and verbatim line text.
Uncited deadlines or effort estimates are strictly rejected. Missing fields stay null.
"""

from __future__ import annotations

import json
import math
import os
import re, unicodedata
from datetime import date, datetime, time, timedelta
from typing import Any

from app.models import (
    CitedField,
    ParsedNoticeTask,
    ParseNoticeRequest,
    ParseNoticeResponse,
)

MAX_NOTICE_CHARS = 8000
MAX_NOTICE_LINES = 150

def ai_extraction_allowed() -> bool:
    """AI extraction is opt-in server-side; a configured key alone is not consent."""
    return os.getenv("ALLOW_AI_NOTICE_EXTRACTION", "false").strip().lower() in {"1","true","yes","on"}

_BANGLA_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")

_WEEKDAYS = {
    "monday": 0,
    "mon": 0,
    "shombar": 0,
    "sombar": 0,
    "সোমবার": 0,
    "tuesday": 1,
    "tue": 1,
    "mongolbar": 1,
    "মঙ্গলবার": 1,
    "wednesday": 2,
    "wed": 2,
    "budhbar": 2,
    "বুধবার": 2,
    "thursday": 3,
    "thu": 3,
    "brihospotibar": 3,
    "বৃহস্পতিবার": 3,
    "friday": 4,
    "fri": 4,
    "shukrobar": 4,
    "শুক্রবার": 4,
    "saturday": 5,
    "sat": 5,
    "shonibar": 5,
    "শনিবার": 5,
    "sunday": 6,
    "sun": 6,
    "robibar": 6,
    "রবিবার": 6,
}


def _norm_digits(text: str) -> str:
    return text.translate(_BANGLA_DIGITS)


def _extract_time_from_line(norm_line: str) -> time | None:
    lower = norm_line.lower()

    # 12h with am/pm e.g. 11:59 pm or 5pm
    m_ampm = re.search(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", lower)
    if m_ampm:
        hr = int(m_ampm.group(1))
        mn = int(m_ampm.group(2) or 0)
        ampm = m_ampm.group(3)
        if 1 <= hr <= 12 and 0 <= mn <= 59:
            if ampm == "pm" and hr != 12:
                hr += 12
            elif ampm == "am" and hr == 12:
                hr = 0
            return time(hr, mn)

    # Bangla / Banglish time-of-day hints + hour(:min)
    m_bn_time = re.search(
        r"(?:rat|raat|bikal|bikel|shondha|sondha|sokal|dupur|রাত|বিকাল|সন্ধ্যা|সকাল|দুপুর)\s*(\d{1,2})(?:[:\.](\d{2}))?",
        lower,
    )
    if m_bn_time:
        hr = int(m_bn_time.group(1))
        mn = int(m_bn_time.group(2) or 0)
        phrase = m_bn_time.group(0)
        if 0 <= hr <= 23 and 0 <= mn <= 59:
            is_pm_hint = any(
                k in phrase
                for k in ("rat", "raat", "bikal", "bikel", "shondha", "sondha", "রাত", "বিকাল", "সন্ধ্যা")
            )
            if ("rat" in phrase or "raat" in phrase or "রাত" in phrase) and hr == 12:
                hr = 0
            elif is_pm_hint and 1 <= hr <= 11:
                hr += 12
            elif ("dupur" in phrase or "দুপুর" in phrase) and 1 <= hr <= 5:
                hr += 12
            return time(hr, mn)

    # 24h HH:MM
    m_24 = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", lower)
    if m_24:
        return time(int(m_24.group(1)), int(m_24.group(2)))

    return None


def _extract_date_from_line(norm_line: str, ref_dt: datetime) -> date | None:
    lower = norm_line.lower()

    # ISO YYYY-MM-DD (supported year range only)
    m_iso = re.search(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b", lower)
    if m_iso:
        year = int(m_iso.group(1))
        if not (2020 <= year <= 2100):
            return None
        try:
            return date(year, int(m_iso.group(2)), int(m_iso.group(3)))
        except ValueError:
            return None

    # DD/MM/YYYY or DD-MM-YYYY
    m_dmy = re.search(r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b", lower)
    if m_dmy:
        year = int(m_dmy.group(3))
        if not (2020 <= year <= 2100):
            return None
        try:
            return date(year, int(m_dmy.group(2)), int(m_dmy.group(1)))
        except ValueError:
            return None

    # Relative days in English, Banglish, Bangla. Word boundaries matter:
    # "sakal"/"bikal" (morning/afternoon) and সকাল/বিকাল contain "kal"/কাল
    # but are times of day, NOT tomorrow; আগামীকাল is tomorrow explicitly.
    bn = r"\u0980-\u09FF"
    if re.search(r"(?<![a-z])(?:day after tomorrow|porshu)(?![a-z])", lower) or re.search(
        rf"(?<![{bn}])পরশু(?![{bn}])", lower
    ):
        return (ref_dt + timedelta(days=2)).date()
    if re.search(r"(?<![a-z])(?:tomorrow|agomikal|agamikal|kal)(?![a-z])", lower) or re.search(
        rf"(?<![{bn}])(?:আগামীকাল|কাল)(?![{bn}])", lower
    ):
        return (ref_dt + timedelta(days=1)).date()
    if re.search(r"(?<![a-z])(?:today|ajke|aaj)(?![a-z])", lower) or re.search(
        rf"(?<![{bn}])(?:আজকে|আজ)(?![{bn}])", lower
    ):
        return ref_dt.date()

    # Named weekdays
    for name, wd in _WEEKDAYS.items():
        if re.search(rf"(?:^|\W){re.escape(name)}(?:$|\W)", lower):
            delta = (wd - ref_dt.weekday()) % 7 or 7
            return (ref_dt + timedelta(days=delta)).date()

    return None


def _extract_datetime_from_line(norm_line: str, ref_dt: datetime) -> datetime | None:
    d = _extract_date_from_line(norm_line, ref_dt)
    if d is None:
        return None
    t = _extract_time_from_line(norm_line) or time(23, 59)
    return datetime.combine(d, t, tzinfo=ref_dt.tzinfo)


def _segment_datetime(norm_line: str, ref_dt: datetime, keywords: tuple[str, ...]) -> datetime | None:
    """Datetime in the clause after a role keyword (single-line start+deadline)."""
    lower = norm_line.lower()
    role_words = ("deadline", "due", "submit", "starts", "start", "release", "effort", "শেষ", "জমা", "শুরু")
    for kw in keywords:
        pos = lower.find(kw)
        if pos < 0:
            continue
        seg = norm_line[pos + len(kw):]
        seg_lower = seg.lower()
        cut = len(seg)
        for rw in role_words:
            if rw == kw:
                continue
            j = seg_lower.find(rw)
            if 0 <= j < cut:
                cut = j
        for sep in (",", ";"):
            j = seg.find(sep)
            if 0 <= j < cut:
                cut = j
        dt = _extract_datetime_from_line(seg[:cut], ref_dt)
        if dt is not None:
            return dt
    return None


def _ceil_half_hour(val: float) -> float | None:
    """Effort is modeled in 30-min slots: always round UP, never down,
    so 1.1h / 65 minutes cannot be modeled as less work than stated."""
    if not math.isfinite(val) or val <= 0:
        return None
    out = max(0.5, math.ceil(val * 2.0 - 1e-9) / 2.0)
    return out if out <= 168.0 else None


def _extract_effort_from_line(norm_line: str) -> float | None:
    lower = norm_line.lower()
    if any(k in lower for k in ("extension","extend","window","deadline","due ","submit","joma","জমা")) and not any(k in lower for k in ("effort","lagbe","লাগবে","সময় লাগবে","estimated","takes")):
        return None
    m=re.search(r"(\d+(?:\.\d+)?)\s*(?:h|hours?|ghonta|ghanta|ঘণ্টা|ঘন্টা)\s*(\d{1,2})\s*(?:m|min|minutes?|minit|মিনিট)\b",lower)
    if m: return _ceil_half_hour(float(m.group(1))+int(m.group(2))/60)
    mm=re.search(r"(\d{1,3})\s*(?:minutes?|mins?|minit|মিনিট)\b",lower)
    if mm and not re.search(r"(?:ঘণ্টা|ঘন্টা|hours?|ghonta)",lower):
        return _ceil_half_hour(int(mm.group(1))/60)
    patterns = [
        r"(?<!:)(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b",
        r"(\d+(?:\.\d+)?)\s*(?:ghonta|ghanta)\b",
        r"(\d+(?:\.\d+)?)\s*(?:ঘণ্টা|ঘন্টা|ঘঃ)",
    ]
    for pat in patterns:
        m = re.search(pat, lower)
        if m:
            val = float(m.group(1))
            if 0.0 < val <= 168.0:
                return _ceil_half_hour(val)
    return None


def _split_blocks(lines: list[str]) -> list[list[tuple[int, str]]]:
    """Group non-empty source lines into task blocks while preserving exact 0-based indices."""
    header_re = re.compile(
        r"^\s*(?:\d+[\.\)]\s+|(?:task|title|assignment|project|lab|quiz|কাজ|অ্যাসাইনমেন্ট|ল্যাব|প্রজেক্ট)\s*[:\-])",
        re.IGNORECASE,
    )
    non_empty = [(i, ln) for i, ln in enumerate(lines) if ln.strip()]
    if not non_empty:
        return []

    # First check blank-line separated paragraphs
    paragraphs: list[list[tuple[int, str]]] = []
    cur: list[tuple[int, str]] = []
    for idx, raw in enumerate(lines):
        if raw.strip():
            cur.append((idx, raw))
        elif cur:
            paragraphs.append(cur)
            cur = []
    if cur:
        paragraphs.append(cur)

    # If single paragraph has multiple explicit task headers (e.g. "1. ...", "2. ..."), split by header
    final_blocks: list[list[tuple[int, str]]] = []
    for para in paragraphs:
        header_hits = [k for k, (_, txt) in enumerate(para) if header_re.match(txt)]
        if len(header_hits) > 1:
            sub: list[tuple[int, str]] = []
            for idx, txt in para:
                if header_re.match(txt) and sub:
                    final_blocks.append(sub)
                    sub = [(idx, txt)]
                else:
                    sub.append((idx, txt))
            if sub:
                final_blocks.append(sub)
        else:
            final_blocks.append(para)
    return final_blocks


def _parse_offline_deterministic(
    lines: list[str], ref_dt: datetime
) -> list[ParsedNoticeTask]:
    blocks = _split_blocks(lines)
    parsed: list[ParsedNoticeTask] = []

    for blk in blocks:
        title_field = CitedField()
        deadline_field = CitedField()
        effort_field = CitedField()
        earliest_field = CitedField()
        optional_field = CitedField()

        # Pass 1: Look for explicit labels / values on each line in the block
        for idx, raw in blk:
            norm = _norm_digits(raw)
            lower = norm.lower()

            # Title
            m_title = re.match(
                r"^\s*(?:\d+[\.\)]\s+|[-*]\s+)?(?:title|task|assignment|project|lab|quiz|subject|কাজ|বিষয়|অ্যাসাইনমেন্ট)\s*[:\-]\s*(.+)$",
                raw.strip(),
                re.IGNORECASE,
            )
            if title_field.value is None and m_title:
                cleaned = m_title.group(1).strip()
                if cleaned:
                    title_field = CitedField(
                        value=cleaned, source_line_index=idx, source_line_text=raw
                    )

            # Earliest start (must precede generic deadline check on same line)
            is_start_line = any(
                k in lower
                for k in (
                    "earliest_start",
                    "earliest start",
                    "available from",
                    "starts from","starts","start:",
                    "release",
                    "shuru",
                    "theke",
                    "শুরু",
                )
            )
            if earliest_field.value is None and is_start_line:
                dt = _segment_datetime(norm, ref_dt, ("earliest start","available from","starts from","starts","start:","start","release","shuru","শুরু")) or _extract_datetime_from_line(norm, ref_dt)
                if dt is not None:
                    earliest_field = CitedField(
                        value=dt.isoformat(),
                        source_line_index=idx,
                        source_line_text=raw,
                    )

            # Deadline
            is_deadline_line = any(
                k in lower
                for k in (
                    "deadline",
                    "due",
                    "submit",
                    "joma",
                    "moddhe",
                    "শেষ",
                    "জমা",
                    "মধ্যে",
                )
            ) or (not is_start_line and _extract_date_from_line(norm, ref_dt) is not None)
            if deadline_field.value is None and is_deadline_line:
                dt = (_segment_datetime(norm, ref_dt, ("deadline","due","submit","joma","শেষ","জমা")) if is_start_line else None) or (None if is_start_line else _extract_datetime_from_line(norm, ref_dt))
                if dt is not None:
                    deadline_field = CitedField(
                        value=dt.isoformat(),
                        source_line_index=idx,
                        source_line_text=raw,
                    )

            # Effort
            if effort_field.value is None:
                eff = _extract_effort_from_line(norm)
                if eff is not None:
                    effort_field = CitedField(
                        value=eff, source_line_index=idx, source_line_text=raw
                    )

            # Optionality
            if optional_field.value is None:
                if any(
                    k in lower
                    for k in ("optional", "bonus", "extra credit", "অপশনাল", "ঐচ্ছিক")
                ):
                    optional_field = CitedField(
                        value=True, source_line_index=idx, source_line_text=raw
                    )
                elif any(
                    k in lower
                    for k in ("mandatory", "required", "compulsory", "বাধ্যতামূলক")
                ):
                    optional_field = CitedField(
                        value=False, source_line_index=idx, source_line_text=raw
                    )

        # Fallback title: first line of block (never invented, cites exact first line)
        if title_field.value is None and blk:
            idx0, raw0 = blk[0]
            cleaned0 = re.sub(r"^\s*(?:\d+[\.\)]\s+|[-*]\s+)", "", raw0).strip()
            if cleaned0:
                title_field = CitedField(
                    value=cleaned0[:160], source_line_index=idx0, source_line_text=raw0
                )

        missing = _compute_missing_fields(
            title_field, deadline_field, effort_field, earliest_field, optional_field
        )
        parsed.append(
            ParsedNoticeTask(
                title=title_field,
                deadline=deadline_field,
                effort_hours=effort_field,
                earliest_start=earliest_field,
                optional=optional_field,
                missing_fields=missing,
                requires_user_confirmation=True,
            )
        )

    return parsed


def _compute_missing_fields(
    title: CitedField,
    deadline: CitedField,
    effort: CitedField,
    earliest: CitedField,
    optional: CitedField,
) -> list[str]:
    missing: list[str] = []
    if title.value is None:
        missing.append("title")
    if deadline.value is None:
        missing.append("deadline")
    if effort.value is None:
        missing.append("effort_hours")
    if earliest.value is None:
        missing.append("earliest_start")
    if optional.value is None:
        missing.append("optional")
    return missing


def validate_parsed_tasks(
    source_lines: list[str], tasks: list[ParsedNoticeTask], ref_dt: datetime | None = None
) -> tuple[bool, list[str]]:
    """Strictly verify that every non-null field cites an exact line in source_lines.

    Rejects uncited deadlines or effort estimates (and any uncited non-null field).
    Ensures missing fields are null and requires_user_confirmation is True.
    """
    errors: list[str] = []

    for t_idx, task in enumerate(tasks):
        if not task.requires_user_confirmation:
            errors.append(
                f"Task {t_idx}: requires_user_confirmation must always be True."
            )

        fields: dict[str, CitedField] = {
            "title": task.title,
            "deadline": task.deadline,
            "effort_hours": task.effort_hours,
            "earliest_start": task.earliest_start,
            "optional": task.optional,
        }
        expected_missing: list[str] = []
        for fname, cf in fields.items():
            if cf.value is None:
                expected_missing.append(fname)
                if cf.source_line_index is not None or cf.source_line_text is not None:
                    errors.append(
                        f"Task {t_idx} field '{fname}' is null but has citation metadata."
                    )
                continue

            if cf.source_line_index is None or cf.source_line_text is None:
                errors.append(
                    f"Rejected uncited '{fname}' on task {t_idx}: exact source line index and text are required."
                )
                continue

            if not (0 <= cf.source_line_index < len(source_lines)):
                errors.append(
                    f"Rejected '{fname}' on task {t_idx}: source_line_index {cf.source_line_index} out of range."
                )
                continue

            actual_line = source_lines[cf.source_line_index]
            if actual_line.strip() != cf.source_line_text.strip():
                errors.append(
                    f"Rejected '{fname}' on task {t_idx}: source_line_text does not match line {cf.source_line_index}."
                )

        # Semantic check: the cited line must support the exact VALUE,
        # not merely exist. This is what stops a Gemini hallucination
        # (wrong title / 2030 deadline / optional=true on a Mandatory
        # line) from passing on a real citation.
        ref = ref_dt or datetime.now()
        if task.title.value is not None and task.title.source_line_text:
            title_norm = re.sub(r"\s+", " ", str(task.title.value).strip().lower())
            line_norm = re.sub(r"\s+", " ", task.title.source_line_text.strip().lower())
            if not title_norm or title_norm not in line_norm:
                errors.append(f"Task {t_idx} title not supported by cited line.")
        if task.effort_hours.value is not None and task.effort_hours.source_line_text:
            ev=_extract_effort_from_line(_norm_digits(task.effort_hours.source_line_text))
            try:
                ev_ok = ev is not None and abs(ev-float(task.effort_hours.value))<=0.01
            except (TypeError, ValueError):
                ev_ok = False
            if not ev_ok:
                errors.append(f"Task {t_idx} effort_hours not supported by cited line.")
        for dt_name, role_kws in (
            ("deadline", ("deadline","due","submit","joma","শেষ","জমা")),
            ("earliest_start", ("earliest start","available from","starts from","starts","start:","start","release","shuru","শুরু")),
        ):
            cf = fields[dt_name]
            if cf.value is None or not cf.source_line_text:
                continue
            try:
                claimed = datetime.fromisoformat(str(cf.value))
            except ValueError:
                continue  # reported by ISO check below
            if not (2020 <= claimed.year <= 2100):
                errors.append(f"Task {t_idx} '{dt_name}' year must be between 2020 and 2100.")
                continue
            norm_line = _norm_digits(cf.source_line_text)
            candidates = []
            seg = _segment_datetime(norm_line, ref, role_kws)
            if seg is not None:
                candidates.append(seg)
            whole = _extract_datetime_from_line(norm_line, ref)
            if whole is not None:
                candidates.append(whole)
            # Compare wall-clock fields: a cited "Friday 5pm" supports
            # 17:00 on that Friday in any offset frame, nothing else.
            def _wall(d: datetime) -> tuple:
                return (d.year, d.month, d.day, d.hour, d.minute)
            if _wall(claimed) not in {_wall(c) for c in candidates}:
                errors.append(f"Task {t_idx} {dt_name} not supported by cited line.")
        if task.optional.value is not None and task.optional.source_line_text:
            line_low = task.optional.source_line_text.lower()
            neg_optional = any(k in line_low for k in ("not optional","non-optional","non optional"))
            has_optional = any(k in line_low for k in ("optional","bonus","extra credit","অপশনাল","ঐচ্ছিক"))
            has_mandatory = any(k in line_low for k in ("mandatory","required","compulsory","বাধ্যতামূলক"))
            supported = None
            if neg_optional or has_mandatory:
                supported = False
            elif has_optional:
                supported = True
            if not isinstance(task.optional.value, bool) or supported is None or task.optional.value is not supported:
                errors.append(f"Task {t_idx} optional not supported by cited line.")
        # Validate effort numeric bounds when present
        if task.effort_hours.value is not None:
            try:
                eff_val = float(task.effort_hours.value)
                if eff_val <= 0 or eff_val > 168:
                    errors.append(
                        f"Task {t_idx} effort_hours ({eff_val}) out of valid range (0, 168]."
                    )
            except (TypeError, ValueError):
                errors.append(f"Task {t_idx} effort_hours must be numeric.")

        # Validate ISO datetime parseability for deadline/earliest_start when present
        for dt_field in ("deadline", "earliest_start"):
            cf = fields[dt_field]
            if cf.value is not None:
                try:
                    datetime.fromisoformat(str(cf.value))
                except ValueError:
                    errors.append(
                        f"Task {t_idx} '{dt_field}' is not a valid ISO-8601 datetime."
                    )

        task.missing_fields = expected_missing

    return len(errors) == 0, errors


def _call_gemini_parser(
    source_lines: list[str], ref_dt: datetime
) -> list[ParsedNoticeTask]:
    """Use Gemini ONLY for structured extraction with mandatory exact line citations."""
    from google import genai
    from google.genai import types

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured.")

    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    numbered = "\n".join(f"[{i}] {line}" for i, line in enumerate(source_lines))
    prompt = (
        "You extract assignment tasks from student notices in English, Banglish, or Bangla.\n"
        f"Reference datetime for relative dates: {ref_dt.isoformat()}.\n"
        "STRICT RULES:\n"
        "1. NEVER invent or guess missing deadlines or effort hours. If not explicitly stated in the notice, set value=null, source_line_index=null, source_line_text=null.\n"
        "2. A date with no stated time means 23:59 that day. Effort hours must be rounded UP to the next 0.5h (1.1h -> 1.5), never down. Title must be copied verbatim from its cited line.\n"
        "3. Every non-null field MUST cite the exact 0-based line index and exact verbatim line text from the numbered notice below.\n"
        "4. Return ONLY JSON matching: {\"tasks\": [{\"title\": {\"value\": str|null, \"source_line_index\": int|null, \"source_line_text\": str|null}, "
        "\"deadline\": {\"value\": ISO8601_str|null, \"source_line_index\": int|null, \"source_line_text\": str|null}, "
        "\"effort_hours\": {\"value\": float|null, \"source_line_index\": int|null, \"source_line_text\": str|null}, "
        "\"earliest_start\": {\"value\": ISO8601_str|null, \"source_line_index\": int|null, \"source_line_text\": str|null}, "
        "\"optional\": {\"value\": bool|null, \"source_line_index\": int|null, \"source_line_text\": str|null}}]}.\n\n"
        f"NOTICE LINES:\n{numbered}"
    )

    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(
        model=model_name,
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.0,
            response_mime_type="application/json",
        ),
    )
    payload: dict[str, Any] = json.loads(response.text or "{}")
    raw_tasks = payload.get("tasks", [])
    if not isinstance(raw_tasks, list):
        raise ValueError("AI output 'tasks' must be a list.")

    parsed: list[ParsedNoticeTask] = []
    for item in raw_tasks:
        if not isinstance(item, dict):
            raise ValueError("Each extracted task must be a JSON object.")
        parsed.append(
            ParsedNoticeTask(
                title=CitedField(**(item.get("title") or {})),
                deadline=CitedField(**(item.get("deadline") or {})),
                effort_hours=CitedField(**(item.get("effort_hours") or {})),
                earliest_start=CitedField(**(item.get("earliest_start") or {})),
                optional=CitedField(**(item.get("optional") or {})),
                requires_user_confirmation=True,
            )
        )
    return parsed


def parse_assignment_notice(req: ParseNoticeRequest) -> ParseNoticeResponse:
    """Parse an assignment notice and enforce exact source-line citation rules."""
    text = unicodedata.normalize("NFC", req.notice_text or "")
    if len(text) > MAX_NOTICE_CHARS:
        return ParseNoticeResponse(
            mode="deterministic_offline",
            valid=False,
            errors=[f"Notice exceeds maximum length ({MAX_NOTICE_CHARS} chars)."],
            requires_user_confirmation=True,
        )

    source_lines = text.splitlines()
    if not any(ln.strip() for ln in source_lines):
        return ParseNoticeResponse(
            mode="deterministic_offline",
            valid=False,
            errors=["Notice text cannot be empty."],
            source_lines=source_lines,
            requires_user_confirmation=True,
        )
    if len(source_lines) > MAX_NOTICE_LINES:
        return ParseNoticeResponse(
            mode="deterministic_offline",
            valid=False,
            errors=[f"Notice exceeds maximum line count ({MAX_NOTICE_LINES})."],
            source_lines=source_lines[:MAX_NOTICE_LINES],
            requires_user_confirmation=True,
        )

    ref_dt = req.reference_datetime or datetime.now().replace(microsecond=0)
    if not (2020 <= ref_dt.year <= 2100) or (
        ref_dt.utcoffset() is not None and abs(ref_dt.utcoffset().total_seconds()) > 14 * 3600
    ):
        return ParseNoticeResponse(
            mode="deterministic_offline", valid=False,
            errors=["reference_datetime is out of range; send your current local date/time."],
            source_lines=source_lines, requires_user_confirmation=True,
        )
    api_key_present = bool(os.getenv("GEMINI_API_KEY", "").strip())
    ai_allowed = ai_extraction_allowed()
    warnings=[]
    if req.use_ai and not ai_allowed:
        warnings.append("AI extraction is disabled on this server (ALLOW_AI_NOTICE_EXTRACTION is off); deterministic parsing was used.")
    elif req.use_ai and not api_key_present:
        warnings.append("AI extraction is allowed but no Gemini key is configured; deterministic parsing was used.")

    if req.use_ai and ai_allowed and api_key_present:
        try:
            tasks = _call_gemini_parser(source_lines, ref_dt)
            ok, errors = validate_parsed_tasks(source_lines, tasks, ref_dt)
            return ParseNoticeResponse(
                mode="ai_gemini",
                valid=ok,
                errors=errors,
                source_lines=source_lines,
                tasks=tasks if ok else [],
                warnings=warnings,
                requires_user_confirmation=True,
            )
        except Exception as exc:
            # Never log or leak secret env values; report safe error class only
            return ParseNoticeResponse(
                mode="ai_gemini",
                valid=False,
                errors=[
                    f"AI notice extraction failed validation ({type(exc).__name__}); use deterministic offline mode or manual entry."
                ],
                source_lines=source_lines,
                tasks=[],
                requires_user_confirmation=True,
            )

    tasks = _parse_offline_deterministic(source_lines, ref_dt)
    ok, errors = validate_parsed_tasks(source_lines, tasks, ref_dt)
    return ParseNoticeResponse(
        mode="deterministic_offline",
        valid=ok,
        errors=errors,
        source_lines=source_lines,
        tasks=tasks,
        warnings=warnings,
        requires_user_confirmation=True,
    )
