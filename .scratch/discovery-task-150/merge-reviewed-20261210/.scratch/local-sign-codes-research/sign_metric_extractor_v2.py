#!/usr/bin/env python3
"""Higher-recall, still evidence-bound city sign-code triple extraction.

The v1 extractor only emitted a city when area, height and permit language all
appeared in one combined text window with strict phrase lists. Many real codes
split those rules across sections. This module keeps the same rule: no value is
invented and every emitted value must be tied to verbatim text containing a
sign reference. It broadens phrase coverage and allows the three values to come
from different sections of the same official document.
"""

from __future__ import annotations

import re

from extract_dataset_candidates import sentence_around

SIGN_RE = re.compile(
    r"\b(?:sign|signs|signage|billboard|billboards|advertising)\b", re.I
)
CUE_RE = re.compile(
    r"\b(?:permit|area|height|size|feet|sq\.?\s*ft\.?|maximum|limit)\b", re.I
)
AREA_UNITS = r"(?:square\s+feet|square\s+foot|sq\.?\s*ft\.?|sqft)"
HEIGHT_UNITS = r"(?:feet|foot|ft\.?)"
CAP_WORDS = (
    r"(?:not\s+(?:to\s+)?exceed|maximum|max|larger\s+than|greater\s+than|"
    r"limited\s+to|shall\s+not\s+be\s+(?:larger|greater)|no\s+larger\s+than)"
)

AREA_PATTERNS = [
    re.compile(
        rf"\b{CAP_WORDS}\b[^.]{{0,160}}?\b(\d{{1,5}}(?:,\d{{3}})*)\s*{AREA_UNITS}",
        re.I,
    ),
    re.compile(
        rf"\b(\d{{1,5}}(?:,\d{{3}})*)\s*{AREA_UNITS}\b[^.]{{0,100}}?"
        r"\b(?:maximum|max|limit|cap|not\s+to\s+exceed|shall\s+not\s+exceed)\b",
        re.I,
    ),
    re.compile(
        r"\b(\d{1,3})\s*%\s*of\s+(?:the\s+)?(?:facade|façade|wall\s+area)", re.I
    ),
    re.compile(
        r"\b(?:sign|display|face)\s+area\b[^.]{{0,120}}?\b(\d{{1,5}}(?:,\d{{3}})*)\s*{AREA_UNITS}",
        re.I,
    ),
]

HEIGHT_PATTERNS = [
    re.compile(
        rf"\b(?:height|sign|structure)\b[^.]{{0,180}}?{CAP_WORDS}[^.]{{0,120}}?"
        rf"\b(\d{{1,3}})\s*{HEIGHT_UNITS}",
        re.I,
    ),
    re.compile(
        rf"\b(\d{{1,3}})\s*{HEIGHT_UNITS}\b[^.]{{0,100}}?"
        r"\b(?:in\s+height|high|height\s+limit)\b",
        re.I,
    ),
    re.compile(
        rf"\bheight\s+(?:of|shall\s+be|limit(?:ed)?(?:\s+to)?)\b[^.]{{0,80}}?"
        rf"\b(\d{{1,3}})\s*{HEIGHT_UNITS}",
        re.I,
    ),
]

PERMIT_PATTERNS = [
    re.compile(r"\bsign\s+permit\b", re.I),
    re.compile(r"\bpermit\s+(?:is|shall\s+be)\s+required\b", re.I),
    re.compile(r"\bpermit\s+(?:must|shall)\s+be\s+(?:obtained|issued|filed)\b", re.I),
    re.compile(r"\b(?:requires?|require)\s+a\s+(?:sign\s+)?permit\b", re.I),
    re.compile(r"\bapplication\s+for\s+(?:a\s+)?(?:sign\s+)?permit\b", re.I),
    re.compile(
        r"\bno\s+sign\s+(?:shall|may)\b[^.]{0,180}?"
        r"\b(?:erected|installed|placed|maintained)\b[^.]{0,120}?"
        r"\b(?:without|unless)\b[^.]{0,80}?\bpermit\b",
        re.I,
    ),
]


def _window(text: str, start: int, end: int, before: int, after: int) -> str:
    return text[max(0, start - before) : min(len(text), end + after)]


AREA_CAP_RE = re.compile(
    r"\b(?:not\s+(?:to\s+)?exceed|maximum|max\s+area|maximum\s+area|"
    r"limited\s+to|no\s+larger\s+than|shall\s+not\s+be\s+(?:larger|greater))\b",
    re.I,
)
AREA_BAD_RE = re.compile(
    r"\b(?:minimum|at\s+least|not\s+less\s+than|setback|frontage|parking|"
    r"lot\s+area|gross\s+floor\s+area|floor\s+area)\b",
    re.I,
)
HEIGHT_CAP_RE = re.compile(
    r"(?:\bheight\b[^.]{0,180}?\b(?:not\s+(?:to\s+)?exceed|maximum|"
    r"limited\s+to|height\s+limit|height\s+shall)\b)|"
    r"(?:\b(?:not\s+(?:to\s+)?exceed|maximum|limited\s+to)\b[^.]{0,180}?\bheight\b)",
    re.I,
)
HEIGHT_BAD_RE = re.compile(
    r"\b(?:minimum|not\s+less\s+than|clearance|speed|sidewalk|grade|"
    r"frontage|distance|outlet|receptacle|frontage)\b",
    re.I,
)
PERMIT_OK_RE = re.compile(
    r"\b(?:sign\s+permit|permit\s+(?:is|shall\s+be)\s+required|"
    r"permit\s+(?:must|shall)\s+be\s+(?:obtained|issued|filed)|"
    r"(?:requires?|require)\s+a\s+(?:sign\s+)?permit|"
    r"application\s+for\s+(?:a\s+)?(?:sign\s+)?permit|"
    r"no\s+sign\s+(?:shall|may)[^.]{0,180}?(?:without|unless)[^.]{0,80}?permit)\b",
    re.I,
)
PERMIT_BAD_RE = re.compile(r"\b(?:punishable|fine|rejected|denied)\b", re.I)


def is_noisy_condition(condition: str) -> bool:
    lower = condition.lower().lstrip()
    return condition.count("|") >= 3 or lower.startswith("table ")


def area_evidence_ok(condition: str, before: str) -> bool:
    evidence = f"{before} {condition}"
    if not AREA_CAP_RE.search(evidence):
        return False
    if AREA_BAD_RE.search(evidence):
        return False
    threshold = re.search(
        r"\b(?:greater|larger)\s+than(?:\s+[\w-]+){0,4}\s*$", before, re.I
    )
    if threshold and not re.search(
        r"\b(?:no|not\s+be|shall\s+not\s+be)\s+(?:larger|greater)\s+than\b",
        before,
        re.I,
    ):
        return False
    return True


def height_evidence_ok(condition: str) -> bool:
    return bool(HEIGHT_CAP_RE.search(condition)) and not bool(
        HEIGHT_BAD_RE.search(condition)
    )


def permit_evidence_ok(condition: str) -> bool:
    return bool(PERMIT_OK_RE.search(condition)) and not bool(
        PERMIT_BAD_RE.search(condition)
    )


def find_area_matches(text: str) -> list[tuple[int, str, str, int]]:
    matches: list[tuple[int, str, str, int]] = []
    for pattern in AREA_PATTERNS:
        for match in pattern.finditer(text):
            window = _window(text, match.start(), match.end(), 180, 120)
            sign_hits = len(SIGN_RE.findall(window))
            if sign_hits < 1:
                continue
            number = int(match.group(1).replace(",", ""))
            if number <= 0 or number > 100000:
                continue
            condition = sentence_around(text, match.start(), match.end())
            if not SIGN_RE.search(condition) or is_noisy_condition(condition):
                continue
            lower = window.lower()
            if match.re is AREA_PATTERNS[3] and not re.search(CAP_WORDS, window, re.I):
                continue
            before = text[max(0, match.start(1) - 120) : match.start(1)].lower()
            if not area_evidence_ok(condition, before):
                continue
            score = sign_hits * 3
            if any(
                key in lower
                for key in (
                    "sign area",
                    "area of such sign",
                    "display area",
                    "face area",
                    "size limitation",
                )
            ):
                score += 6
            if any(key in lower for key in ("setback", "frontage", "parking", "lot area")):
                score -= 4
            value = f"{number}% of facade" if "%" in match.group(0) else f"{number} sq ft"
            matches.append((score, value, condition[:260], match.start()))
    return matches


def find_height_matches(text: str) -> list[tuple[int, str, str, int]]:
    matches: list[tuple[int, str, str, int]] = []
    for pattern in HEIGHT_PATTERNS:
        for match in pattern.finditer(text):
            window = _window(text, match.start(), match.end(), 200, 120)
            sign_hits = len(SIGN_RE.findall(window))
            if sign_hits < 1:
                continue
            number = int(match.group(1))
            if number <= 0 or number > 200:
                continue
            lower = window.lower()
            if "fixture" in lower or "lighting" in lower:
                continue
            condition = sentence_around(text, match.start(), match.end())
            if not SIGN_RE.search(condition) or is_noisy_condition(condition):
                continue
            if not height_evidence_ok(condition):
                continue
            score = sign_hits * 3
            if any(key in lower for key in ("in height", "height shall", "maximum height", "sign height")):
                score += 6
            if "above sidewalk" in lower or "above grade" in lower:
                score -= 4
            matches.append((score, f"{number} ft", condition[:260], match.start()))
    return matches


def find_permit_matches(text: str) -> list[tuple[int, str, str, int]]:
    matches: list[tuple[int, str, str, int]] = []
    for pattern in PERMIT_PATTERNS:
        for match in pattern.finditer(text):
            window = _window(text, match.start(), match.end(), 180, 180)
            sign_hits = len(SIGN_RE.findall(window))
            if sign_hits < 1:
                continue
            condition = sentence_around(text, match.start(), match.end())
            if not SIGN_RE.search(condition) or is_noisy_condition(condition):
                continue
            if not re.search(
                r"\b(?:signs|signage|billboards?|advertising)\b|\bsign\s+(?:permit|area|height)\b",
                condition,
                re.I,
            ):
                continue
            lower = condition.lower()
            negated = bool(
                re.search(
                    r"\b(?:no\s+(?:sign\s+)?permit\b[^.]{0,80}?\brequired\b|"
                    r"shall\s+not\s+require|does\s+not\s+require|"
                    r"do\s+not\s+require|not\s+be\s+required|"
                    r"exempt(?:ed)?\s+from\s+(?:a\s+)?(?:sign\s+)?permit)\b",
                    lower,
                )
            )
            if negated or not permit_evidence_ok(condition):
                continue
            score = sign_hits * 3
            if "sign permit" in lower:
                score += 5
            matches.append((score, "Permit required", condition[:260], match.start()))
    return matches


def extract_metrics(text: str) -> dict[str, list[tuple[int, str, str, int]]]:
    return {
        "area": find_area_matches(text),
        "height": find_height_matches(text),
        "permit": find_permit_matches(text),
    }


def _best(items: list[tuple[int, str, str, int]]) -> tuple[int, str, str, int] | None:
    return max(items, key=lambda item: item[0]) if items else None


def _triple_from_best(
    area: tuple[int, str, str, int],
    height: tuple[int, str, str, int],
    permit: tuple[int, str, str, int],
    same_section: bool,
) -> dict:
    return {
        "maxArea": area[1],
        "height": height[1],
        "permit": permit[1],
        "conditions": {
            "maxArea": area[2],
            "height": height[2],
            "permit": permit[2],
        },
        "score": area[0] + height[0] + permit[0] + (12 if same_section else 0),
        "sameSection": same_section,
    }


def is_sign_section(header: str, content: str) -> bool:
    if len(content) < 40:
        return False
    if not (SIGN_RE.search(header) or len(SIGN_RE.findall(content)) >= 2):
        return False
    return bool(CUE_RE.search(content))


def choose_triple(sections: list[tuple[str, str]]) -> dict | None:
    """Choose the best supported triple, preferring one section when possible."""
    per_section: list[tuple[int, str, str, int, str, str, str]] = []
    global_best: dict[str, tuple[int, str, str, int] | None] = {
        "area": None,
        "height": None,
        "permit": None,
    }

    for header, content in sections:
        text = f"{header}. {content}" if header else content
        metrics = extract_metrics(text)
        bests = {key: _best(items) for key, items in metrics.items()}
        for key in global_best:
            if bests[key] and (
                global_best[key] is None or bests[key][0] > global_best[key][0]
            ):
                global_best[key] = bests[key]
        if all(bests.values()):
            area, height, permit = bests["area"], bests["height"], bests["permit"]
            score = area[0] + height[0] + permit[0] + 12
            per_section.append((score, area[1], height[1], permit[1], area[2], height[2], permit[2]))

    if per_section:
        _, area_value, height_value, permit_value, area_cond, height_cond, permit_cond = max(
            per_section, key=lambda item: item[0]
        )
        return {
            "maxArea": area_value,
            "height": height_value,
            "permit": permit_value,
            "conditions": {
                "maxArea": area_cond,
                "height": height_cond,
                "permit": permit_cond,
            },
            "score": max(item[0] for item in per_section),
            "sameSection": True,
        }

    if all(global_best.values()):
        return _triple_from_best(
            global_best["area"], global_best["height"], global_best["permit"], False
        )
    return None
