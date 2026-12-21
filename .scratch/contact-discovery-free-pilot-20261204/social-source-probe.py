"""Bounded social-source validation. Raw website/account data stays in memory.

The importable parser makes no HTTP calls. The CLI requests only platform robots
files and writes aggregate states/hashes, never account URLs, handles or contacts.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, unquote, urljoin, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser

USER_AGENT = "SignFlowContactResearch/1.0"
MAX_BYTES = 262144
ROOT = Path(__file__).resolve().parent

POLICIES = {
    "facebook": {
        "state": "TOKEN_AND_PUBLIC_PAGE_ACCESS_REVIEW_REQUIRED",
        "contact_state": "ACCOUNT_LINK_ONLY_NO_CONTACT_OBTAINED",
        "without_token_api_fields": [],
        "source": "https://developers.facebook.com/documentation/development/features-reference/page-public-metadata-access",
        "reason": "Pages API access is separate from a website publishing a Page link.",
    },
    "instagram": {
        "state": "TOKEN_AND_PROFESSIONAL_ACCOUNT_REQUIRED_KNOWN_USERNAME",
        "contact_state": "ACCOUNT_LINK_ONLY_NO_CONTACT_OBTAINED",
        "without_token_api_fields": [],
        "source": "https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery",
        "reason": "Business Discovery needs a known username and authorized access; no general public email/phone fields.",
    },
    "linkedin": {
        "state": "NO_OPEN_STRANGER_PEOPLE_CONTACT_API",
        "contact_state": "ACCOUNT_LINK_ONLY_NO_CONTACT_OBTAINED",
        "without_token_api_fields": [],
        "source": "https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access",
        "reason": "Open profile/email scopes concern the consenting member; broader people/sales access is restricted.",
    },
    "whatsapp": {
        "state": "PUBLISHED_CLICK_TO_CHAT_ROUTE_NO_DIRECTORY_LOOKUP",
        "contact_state": "WEBSITE_PUBLISHED_CHANNEL_ROUTE_ONLY",
        "without_token_api_fields": [],
        "source": "https://faq.whatsapp.com/5913398998672934",
        "reason": "A website-published route may identify a business channel, not a named buyer or opt-in to messages.",
    },
    "youtube": {
        "state": "API_KEY_REQUIRED_FOR_PUBLIC_CHANNEL_API",
        "contact_state": "ACCOUNT_LINK_ONLY_NO_CONTACT_OBTAINED",
        "without_token_api_fields": [],
        "source": "https://developers.google.com/youtube/data/reference/rest/v3/channels",
        "reason": "Public API reads require project credentials; channel resources do not expose business inquiry email.",
    },
    "tiktok": {
        "state": "USER_AUTHORIZATION_REQUIRED_DISPLAY_API",
        "contact_state": "ACCOUNT_LINK_ONLY_NO_CONTACT_OBTAINED",
        "without_token_api_fields": [],
        "source": "https://developers.tiktok.com/doc/display-api-get-started/",
        "reason": "Display API reads authorized users; Research API is not for this commercial lead use.",
    },
    "x": {
        "state": "API_AUTHORIZATION_AND_PAID_CREDITS_REQUIRED",
        "contact_state": "ACCOUNT_LINK_ONLY_NO_CONTACT_OBTAINED",
        "without_token_api_fields": [],
        "source": "https://docs.x.com/x-api/users/lookup/introduction",
        "reason": "Public user lookup is a credentialed API capability, not an anonymous contact directory.",
    },
}

HOSTS = {
    "facebook.com": "facebook", "fb.com": "facebook", "fb.me": "facebook",
    "instagram.com": "instagram", "linkedin.com": "linkedin",
    "wa.me": "whatsapp", "api.whatsapp.com": "whatsapp",
    "youtube.com": "youtube", "tiktok.com": "tiktok",
    "x.com": "x", "twitter.com": "x",
}


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _platform(host: str) -> str | None:
    host = host.lower().rstrip(".")
    for domain, platform in HOSTS.items():
        if host == domain or host.endswith("." + domain):
            return platform
    return None


def classify_social_url(value: str, base_url: str) -> dict | None:
    """Return an in-memory candidate, never platform ownership/role proof.

    Caller MUST NOT log/serialize the raw `url`. Use summarize_social_links for
    on-disk evidence. Only supplied merchant HTML is parsed; no account fetched.
    """
    if not isinstance(value, str) or len(value) > 4096:
        return None
    try:
        parsed = urlsplit(urljoin(base_url, value.strip()))
        host = (parsed.hostname or "").lower()
    except ValueError:
        return None
    if parsed.scheme not in {"http", "https"} or parsed.username or parsed.password:
        return None
    platform = _platform(host)
    if platform is None:
        return None
    path = re.sub(r"/+", "/", parsed.path).rstrip("/")
    parts = [unquote(part).lower() for part in path.split("/") if part]
    if not parts:
        return None
    first = parts[0]
    blocked = {
        "facebook": {"sharer", "sharer.php", "share", "share.php", "dialog", "plugins", "login", "login.php", "l.php", "help", "watch", "reel", "events", "groups"},
        "instagram": {"p", "reel", "reels", "stories", "explore", "accounts", "direct", "share"},
        "linkedin": {"sharearticle", "sharing", "feed", "login", "uas", "jobs"},
        "youtube": {"watch", "shorts", "playlist", "embed", "results", "redirect"},
        "tiktok": {"login", "embed", "share", "tag", "music"},
        "x": {"intent", "share", "search", "i", "home", "login", "compose", "hashtag"},
    }
    if first in blocked.get(platform, set()):
        return None
    if platform == "linkedin" and (first not in {"in", "company", "school", "showcase"} or len(parts) != 2):
        return None
    if platform == "youtube" and not (first.startswith("@") or (first in {"channel", "c", "user"} and len(parts) == 2)):
        return None
    if platform == "tiktok" and (not first.startswith("@") or len(parts) > 1):
        return None
    if platform in {"instagram", "x"} and len(parts) != 1:
        return None
    query = ""
    if platform == "facebook" and first == "profile.php":
        query_values = parse_qs(parsed.query)
        if not query_values.get("id") or not query_values["id"][0].isdigit():
            return None
        query = "id=" + query_values["id"][0]
    elif platform == "facebook" and len(parts) > 1 and first not in {"pages", "people", "pg"}:
        return None
    if platform == "whatsapp":
        if host == "api.whatsapp.com" and first == "send":
            phones = parse_qs(parsed.query).get("phone", [])
            if not phones or not re.fullmatch(r"\+?\d{7,15}", phones[0]):
                return None
            # Do not carry website-supplied message text or tracking parameters.
            query = "phone=" + phones[0].lstrip("+")
        elif host == "wa.me" and len(parts) == 1 and re.fullmatch(r"\d{7,15}", parts[0]):
            pass
        else:
            return None
    normalized = urlunsplit(("https", host, path, query, ""))
    policy = POLICIES[platform]
    return {
        "platform": platform,
        "url": normalized,
        "link_hash": _hash(normalized),
        "evidence_state": "MERCHANT_WEBSITE_PUBLISHED_LINK",
        "identity_state": "WEBSITE_LINKED_CANDIDATE_NOT_PLATFORM_VERIFIED",
        "person_role_state": "NOT_OBTAINED",
        "purchase_authority_state": "UNKNOWN",
        "contact_state": policy["contact_state"],
        "api_state": policy["state"],
        "profile_http_state": "NOT_REQUESTED_PERMISSION_NOT_ESTABLISHED",
        "evidence_source": "merchant_html_link",
    }


class _WebsiteLinks(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.ld_chunks = []
        self._in_ld = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])
        if tag == "script" and attrs.get("type", "").lower() == "application/ld+json":
            self._in_ld = True

    def handle_endtag(self, tag):
        if tag == "script":
            self._in_ld = False

    def handle_data(self, data):
        if self._in_ld:
            self.ld_chunks.append(data)


def _same_as_values(value):
    if isinstance(value, dict):
        same_as = value.get("sameAs", [])
        if isinstance(same_as, str):
            yield same_as
        elif isinstance(same_as, list):
            yield from (item for item in same_as if isinstance(item, str))
        for key in ("@graph", "mainEntity", "department", "subOrganization"):
            yield from _same_as_values(value.get(key))
    elif isinstance(value, list):
        for item in value:
            yield from _same_as_values(item)


def discover_social_links(html: str, base_url: str) -> list[dict]:
    """Classify website links only. Return raw candidates in memory, no logging."""
    parser = _WebsiteLinks()
    parser.feed(html)
    candidates = list(parser.links)
    for chunk in parser.ld_chunks:
        try:
            candidates.extend(_same_as_values(json.loads(chunk)))
        except (json.JSONDecodeError, ValueError, TypeError):
            continue
    result = {}
    for candidate in candidates:
        record = classify_social_url(candidate, base_url)
        if record:
            result[record["link_hash"]] = record
    return list(result.values())


extract_official_social_links = discover_social_links


def summarize_social_links(records: list[dict], sample_key: str = "") -> dict:
    """Allowlisted anonymous output. NEVER pass raw candidates to json.dump."""
    return {
        "sample_hash": _hash(sample_key) if sample_key else None,
        "candidate_count": len(records),
        "platform_counts": dict(Counter(r["platform"] for r in records)),
        "contact_state_counts": dict(Counter(r["contact_state"] for r in records)),
        "link_hashes": sorted({r["link_hash"] for r in records}),
        "named_people_obtained": 0,
        "purchase_authority_confirmed": 0,
        "platform_profile_requests": 0,
    }


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


ROBOTS = {
    "facebook": ("https://www.facebook.com/robots.txt", "/business/"),
    "instagram": ("https://www.instagram.com/robots.txt", "/business/"),
    "linkedin": ("https://www.linkedin.com/robots.txt", "/company/"),
    "whatsapp": ("https://wa.me/robots.txt", "/"),
    "youtube": ("https://www.youtube.com/robots.txt", "/channel/"),
    "tiktok": ("https://www.tiktok.com/robots.txt", "/"),
    "x": ("https://x.com/robots.txt", "/"),
}


def _probe_robots(item):
    platform, (url, generic_path) = item
    observed = datetime.now(timezone.utc).isoformat()
    output = {"platform": platform, "url": url, "observed_at": observed,
              "request_count": 1, "redirect_followed": False,
              "profile_requests": 0, "contact_fields_obtained": 0}
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/plain"})
    try:
        with build_opener(_NoRedirect).open(request, timeout=8) as response:
            body = response.read(MAX_BYTES + 1)
            output["http_status"] = response.status
            output["body_hash"] = hashlib.sha256(body).hexdigest()
            output["bytes_read"] = len(body)
            content_type = response.headers.get("Content-Type", "")
            if len(body) > MAX_BYTES:
                output["state"] = "ROBOTS_TOO_LARGE_NO_PERMISSION_ASSUMED"
            elif "html" in content_type.lower() or b"<html" in body[:1024].lower():
                output["state"] = "NON_ROBOTS_RESPONSE_NO_PERMISSION_ASSUMED"
            elif b"user-agent" not in body.lower():
                output["state"] = "ROBOTS_NOT_PARSEABLE_NO_PERMISSION_ASSUMED"
            else:
                robot = RobotFileParser(url)
                robot.parse(body.decode("utf-8", "replace").splitlines())
                output["state"] = "ROBOTS_READ_ONLY"
                output["generic_path"] = generic_path
                output["robots_allows_generic_path_for_research_agent"] = robot.can_fetch(USER_AGENT, urljoin(url, generic_path))
                output["crawl_delay"] = robot.crawl_delay(USER_AGENT)
    except HTTPError as error:
        output["http_status"] = error.code
        output["state"] = "REDIRECT_NOT_FOLLOWED" if 300 <= error.code < 400 else "HTTP_BLOCKED_OR_UNAVAILABLE_NO_PERMISSION_ASSUMED"
    except (URLError, TimeoutError, OSError):
        # No raw error/redirect URL: these may contain account identifiers.
        output["http_status"] = None
        output["state"] = "NETWORK_UNAVAILABLE_NO_PERMISSION_ASSUMED"
    return output


def self_test() -> dict:
    # Entirely synthetic input; no real contact or account fixture.
    html = '''<a href="https://instagram.com/demo-brand/?ref=web">IG</a>
      <a href="https://instagram.com/demo-brand/">duplicate</a>
      <a href="https://facebook.com/sharer/sharer.php?u=example">share</a>
      <a href="https://evil-instagram.com/demo-brand">wrong domain</a>
      <a href="https://linkedin.com/company/demo-brand">company</a>
      <a href="https://x.com/intent/tweet">share</a>
      <a href="https://youtube.com/@demo-brand">channel</a>
      <a href="https://tiktok.com/@demo-brand/video/123">video</a>
      <script type="application/ld+json">{"sameAs":["https://x.com/demo-brand"]}</script>'''
    records = discover_social_links(html, "https://demo.example.invalid")
    assert Counter(r["platform"] for r in records) == {"instagram": 1, "linkedin": 1, "youtube": 1, "x": 1}
    assert all(r["person_role_state"] == "NOT_OBTAINED" for r in records)
    serialized = json.dumps(summarize_social_links(records, "synthetic-sample"))
    assert "demo-brand" not in serialized and "https://" not in serialized
    assert classify_social_url("https://wa.me/12345678901", "https://demo.example.invalid")["contact_state"] == "WEBSITE_PUBLISHED_CHANNEL_ROUTE_ONLY"
    assert classify_social_url("https://api.whatsapp.com/send?text=hello", "https://demo.example.invalid") is None
    assert classify_social_url("https://[malformed", "https://demo.example.invalid") is None
    assert classify_social_url("https://facebook.com/share/p/example", "https://demo.example.invalid") is None
    assert classify_social_url("https://linkedin.com/in/demo-brand/posts", "https://demo.example.invalid") is None
    return {"state": "PASS", "synthetic_parser_checks": 9, "candidate_count": len(records)}


def run_probe():
    checks = self_test()
    with ThreadPoolExecutor(max_workers=4) as pool:
        probes = list(pool.map(_probe_robots, ROBOTS.items()))
    result = {
        "schema_version": 1,
        "observed_at": datetime.now(timezone.utc).isoformat(),
        "scope": "ROBOTS_AND_WEBSITE_LINK_PARSER_ONLY",
        "pii_written": False,
        "self_test": checks,
        "platform_policy_states": POLICIES,
        "http_probes": probes,
        "request_count": sum(row["request_count"] for row in probes),
        "real_merchant_html_samples": 0,
        "real_merchant_social_candidates": 0,
        "contacts_obtained_from_platforms": 0,
        "caveat": "Robots responses are technical crawl evidence, not API access, terms approval, ownership proof, or outreach consent.",
    }
    (ROOT / "social-source-probe.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = ["# 免费社媒来源只读验证", "", f"UTC: {result['observed_at']}", "",
        "本次只请求平台 robots 文件；不请求真实账号、不登录、不调用 API、不发送消息。所有账号 URL 仅允许在调用方内存中处理，落盘使用 allowlist 摘要。", "",
        "| 平台 | HTTP | robots 结果 | 无凭据 API 状态 |", "| --- | --- | --- | --- |"]
    for row in probes:
        lines.append(f"| {row['platform']} | {row['http_status']} | {row['state']} | {POLICIES[row['platform']]['state']} |")
    lines += ["", "OBSERVED：以上 HTTP 状态仅为本机真实 robots 请求结果；不能推导已获平台自动采集许可。官方 API 边界沿用当日已核验文档，链接见 JSON 的 source。", "",
        "OUR DESIGN：调用 discover_social_links(html, base_url) 或 extract_official_social_links 同名别名；返回官网主动公布的候选账号。调用 summarize_social_links(records, sample_key) 后才可落盘，禁止直接序列化包含 url 的 records。", "",
        "官网关联账号不等于平台认证、当地分店匹配、具名负责人或采购权限。排除分享按钮、登录、帖子/视频与伪造域名；支持 a[href] 与 JSON-LD sameAs，去追踪参数并去重。", "",
        "WhatsApp 仅在官网公布具体 click-to-chat route 时标记共享渠道入口，不认为已取得负责人、号码有效性或营销 opt-in。其他平台本轮仅得账号链接，不得计为已取得联系人。", "",
        "真实商户样本数本探针为 0；待主 pilot 调用函数后单独统计，不能把 robots 成功或 synthetic checks 算成商户联系人成功。", "",
        f"验证：合成 parser checks {checks['state']}；平台 robots 请求 {result['request_count']} 次；平台取得联系人 0；真实账号请求 0。"]
    (ROOT / "social-source-probe.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"self_test": checks["state"], "request_count": result["request_count"], "http_status_counts": dict(Counter(str(r["http_status"]) for r in probes)), "contacts_obtained": 0}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        print(json.dumps(self_test()))
    else:
        run_probe()
