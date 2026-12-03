#!/usr/bin/env python3
"""Read-only local knowledge bridge for the history research workflow prototype.

The bridge only reads Markdown notes from configured roots. It binds to loopback
by default and exposes no file-write, delete, or shell-execution endpoints.
"""

from __future__ import annotations

import fnmatch
import json
import mimetypes
import os
import re
import sys
import threading
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / "bridge.config.local.json"
if not CONFIG_PATH.exists():
    CONFIG_PATH = BASE_DIR / "bridge.config.example.json"
INDEX_LOCK = threading.Lock()
INDEX: list[dict] = []
SOURCE_STATS: list[dict] = []
LAST_INDEXED_AT = ""


def load_config() -> dict:
    with CONFIG_PATH.open("r", encoding="utf-8") as handle:
        config = json.load(handle)
    config.setdefault("host", "127.0.0.1")
    config.setdefault("port", 8766)
    config.setdefault("max_results", 12)
    config.setdefault("max_file_kb", 512)
    config.setdefault("allowed_origins", ["http://127.0.0.1:8765", "http://localhost:8765"])
    config.setdefault("sources", [])
    return config


def normalized_path(value: str) -> str:
    return value.replace("\\", "/").lstrip("./")


def resolve_source_root(source: dict) -> Path:
    root = Path(source["root"]).expanduser()
    if not root.is_absolute():
        root = BASE_DIR / root
    return root.resolve()


def matches_any(value: str, patterns: list[str]) -> bool:
    return any(fnmatch.fnmatchcase(value, pattern) for pattern in patterns)


def is_excluded(relative: str, patterns: list[str]) -> bool:
    relative = normalized_path(relative)
    return matches_any(relative, patterns)


def extract_title(content: str, fallback: str) -> str:
    match = re.search(r"^title:\s*['\"]?(.+?)['\"]?\s*$", content, re.MULTILINE | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    for line in content.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
    return fallback


def extract_tags(content: str) -> list[str]:
    match = re.search(r"^tags:\s*\[(.*?)\]\s*$", content, re.MULTILINE | re.IGNORECASE)
    if not match:
        return []
    return [item.strip().strip("'\"") for item in match.group(1).split(",") if item.strip()]


def make_snippet(content: str, query: str, radius: int = 110) -> str:
    compact = re.sub(r"\s+", " ", content).strip()
    if len(compact) <= radius * 2:
        return compact
    lowered = compact.lower()
    terms = [term for term in re.split(r"\s+", query.lower()) if term]
    positions = [lowered.find(term) for term in terms if lowered.find(term) >= 0]
    start = max(0, min(positions) - radius) if positions else 0
    end = min(len(compact), start + radius * 2)
    prefix = "…" if start > 0 else ""
    suffix = "…" if end < len(compact) else ""
    return prefix + compact[start:end] + suffix


def build_index(config: dict) -> None:
    global INDEX, SOURCE_STATS, LAST_INDEXED_AT
    started = time.time()
    entries: list[dict] = []
    stats: list[dict] = []
    max_bytes = int(config.get("max_file_kb", 512)) * 1024

    for source in config.get("sources", []):
        root = resolve_source_root(source)
        include = source.get("include", ["*.md"])
        exclude = source.get("exclude", [])
        count = 0
        if not root.exists():
            stats.append({"id": source.get("id"), "label": source.get("label"), "root": str(root), "count": 0, "available": False})
            continue

        for current, dirs, files in os.walk(root, followlinks=False):
            current_path = Path(current)
            dirs[:] = [
                name for name in dirs
                if not is_excluded(str((current_path / name).relative_to(root)), exclude)
            ]
            for filename in files:
                if not matches_any(filename, include):
                    continue
                path = current_path / filename
                relative = normalized_path(str(path.relative_to(root)))
                if is_excluded(relative, exclude):
                    continue
                try:
                    stat = path.stat()
                    if stat.st_size > max_bytes:
                        continue
                    content = path.read_text(encoding="utf-8", errors="ignore")
                except (OSError, UnicodeError):
                    continue
                if not content.strip():
                    continue
                entries.append({
                    "path": str(path),
                    "relativePath": relative,
                    "source": source.get("id", ""),
                    "sourceLabel": source.get("label", source.get("id", "")),
                    "title": extract_title(content, path.stem),
                    "tags": extract_tags(content),
                    "content": content,
                    "snippet": make_snippet(content, ""),
                    "modifiedAt": datetime.fromtimestamp(stat.st_mtime).isoformat(timespec="seconds"),
                    "size": stat.st_size,
                })
                count += 1
        stats.append({
            "id": source.get("id"),
            "label": source.get("label"),
            "root": str(root),
            "count": count,
            "available": True,
        })

    with INDEX_LOCK:
        INDEX = entries
        SOURCE_STATS = stats
        LAST_INDEXED_AT = datetime.now().isoformat(timespec="seconds")
    elapsed = time.time() - started
    print(f"[knowledge-bridge] indexed {len(entries)} notes in {elapsed:.2f}s", flush=True)


def search_index(query: str, source_id: str, limit: int) -> list[dict]:
    terms = [term for term in re.split(r"\s+", query.strip().lower()) if term]
    if not terms:
        return []
    scored: list[tuple[int, dict]] = []
    with INDEX_LOCK:
        snapshot = list(INDEX)
    for entry in snapshot:
        if source_id and entry["source"] != source_id:
            continue
        title = entry["title"].lower()
        tags = " ".join(entry["tags"]).lower()
        content = entry["content"].lower()
        score = 0
        matched = True
        for term in terms:
            if term not in title and term not in tags and term not in content:
                matched = False
                break
            if term in title:
                score += 8
            elif term in tags:
                score += 5
            else:
                score += 1
        if matched:
            scored.append((score, entry))
    scored.sort(key=lambda item: (-item[0], item[1]["modifiedAt"]), reverse=True)
    results = []
    for score, entry in scored[:limit]:
        results.append({
            "path": entry["path"],
            "relativePath": entry["relativePath"],
            "source": entry["source"],
            "sourceLabel": entry["sourceLabel"],
            "title": entry["title"],
            "tags": entry["tags"],
            "snippet": make_snippet(entry["content"], query),
            "modifiedAt": entry["modifiedAt"],
            "score": score,
        })
    return results


def resolve_note_path(raw_path: str, config: dict) -> Path | None:
    target = Path(unquote(raw_path)).expanduser().resolve()
    for source in config.get("sources", []):
        root = resolve_source_root(source)
        try:
            relative = target.relative_to(root)
        except ValueError:
            continue
        relative_string = normalized_path(str(relative))
        if target.suffix.lower() not in {".md", ".markdown", ".txt"}:
            return None
        if is_excluded(relative_string, source.get("exclude", [])):
            return None
        if target.exists() and target.is_file():
            return target
    return None


class BridgeHandler(BaseHTTPRequestHandler):
    server_version = "HistoryResearchKB/1.0"

    def log_message(self, fmt: str, *args) -> None:
        print(f"[knowledge-bridge] {self.address_string()} {fmt % args}", flush=True)

    def request_origin(self) -> str:
        return (self.headers.get("Origin") or "").strip()

    def origin_allowed(self, config: dict) -> bool:
        origin = self.request_origin()
        return not origin or origin in config.get("allowed_origins", [])

    def cors_headers(self, config: dict) -> None:
        origin = self.request_origin()
        if origin and origin in config.get("allowed_origins", []):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def send_json(self, status: int, payload) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.cors_headers(self.server.config)  # type: ignore[attr-defined]
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        config = self.server.config  # type: ignore[attr-defined]
        if not self.origin_allowed(config):
            self.send_json(403, {"error": "Origin not allowed"})
            return
        self.send_response(204)
        self.cors_headers(config)
        self.end_headers()

    def do_GET(self) -> None:
        config = self.server.config  # type: ignore[attr-defined]
        if not self.origin_allowed(config):
            self.send_json(403, {"error": "Origin not allowed"})
            return
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        config = self.server.config  # type: ignore[attr-defined]
        if parsed.path == "/api/health":
            with INDEX_LOCK:
                count = len(INDEX)
                stats = list(SOURCE_STATS)
                indexed_at = LAST_INDEXED_AT
            self.send_json(200, {
                "status": "online",
                "service": "history-research-knowledge-bridge",
                "version": "1.0.0",
                "read_only": True,
                "notes": count,
                "sources": stats,
                "indexed_at": indexed_at,
            })
            return
        if parsed.path == "/api/kb/sources":
            with INDEX_LOCK:
                stats = list(SOURCE_STATS)
            self.send_json(200, {"sources": stats})
            return
        if parsed.path == "/api/kb/search":
            query = (params.get("q") or [""])[0].strip()
            source_id = (params.get("source") or [""])[0].strip()
            try:
                limit = max(1, min(30, int((params.get("limit") or [config.get("max_results", 12)])[0])))
            except ValueError:
                limit = int(config.get("max_results", 12))
            if not query:
                self.send_json(200, {"results": [], "message": "请输入检索关键词"})
                return
            self.send_json(200, {"results": search_index(query, source_id, limit)})
            return
        if parsed.path == "/api/kb/note":
            raw_path = (params.get("path") or [""])[0]
            target = resolve_note_path(raw_path, config)
            if not target:
                self.send_json(403, {"error": "路径不在允许的知识库范围内，或文件不存在"})
                return
            try:
                content = target.read_text(encoding="utf-8", errors="ignore")
            except OSError as error:
                self.send_json(500, {"error": str(error)})
                return
            self.send_json(200, {
                "path": str(target),
                "title": extract_title(content, target.stem),
                "content": content[:30000],
                "truncated": len(content) > 30000,
            })
            return
        self.send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        config = self.server.config  # type: ignore[attr-defined]
        if not self.origin_allowed(config):
            self.send_json(403, {"error": "Origin not allowed"})
            return
        parsed = urlparse(self.path)
        if parsed.path != "/api/kb/reindex":
            self.send_json(404, {"error": "Not found"})
            return
        build_index(config)
        self.send_json(200, {"status": "ok", "indexed_at": LAST_INDEXED_AT})


def main() -> int:
    config = load_config()
    build_index(config)
    host = config.get("host", "127.0.0.1")
    port = int(config.get("port", 8766))
    server = ThreadingHTTPServer((host, port), BridgeHandler)
    server.config = config  # type: ignore[attr-defined]
    print(f"[knowledge-bridge] listening on http://{host}:{port} (read-only)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
