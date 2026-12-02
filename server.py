#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Vidu API 调试台 - 本地服务
- 托管 public/ 静态页面
- /api/proxy        浏览器转发（规避 CORS）
- /api/agent/*      预留的 AI Agent 操作接口（本机 HTTP API，无浏览器也可用）

用法:
    python server.py            # 默认 http://127.0.0.1:8931
    PORT=9000 python server.py
仅监听本机回环地址，不对外暴露。
"""

import ipaddress
import json
import mimetypes
import os
import socket
import sys
import threading
import time
import uuid
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
AGENT_DIR = os.path.join(BASE_DIR, "agent")
CONFIG_FILE = os.path.join(AGENT_DIR, "configs.json")
SCHEMA_FILE = os.path.join(AGENT_DIR, "schema.json")
SNAPSHOT_FILE = os.path.join(PUBLIC_DIR, "agent-schema.json")

# 资产库：文件落在 data/assets/，索引是 data/assets.json
DATA_DIR = os.path.join(BASE_DIR, "data")
ASSET_DIR = os.path.join(DATA_DIR, "assets")
ASSET_INDEX = os.path.join(DATA_DIR, "assets.json")
MEDIA_PREFIX = "/media/"
ASSET_MAX_BYTES = int(os.environ.get("ASSET_MAX_MB", "300")) * 1024 * 1024

HOST = "127.0.0.1"
DEFAULT_PORT = int(os.environ.get("PORT", "8931"))
TIMEOUT = 120
AGENT_VERSION = "1.0"

# 只允许转发到这些域名，避免本机代理被当成任意跳板
ALLOWED_HOSTS = (
    "api.vidu.cn",
    "api.vidu.com",
    "platform.vidu.cn",
    "platform.vidu.com",
)

TASK_URL = "/ent/v2/tasks/{id}/creations"

# 最近的 Agent 调用记录（内存，重启即清）
LOGS = []


def log(msg):
    print("[%s] %s" % (time.strftime("%H:%M:%S"), msg), flush=True)


def mask_key(key):
    key = str(key or "")
    if not key:
        return ""
    if len(key) <= 8:
        return key[:2] + "****"
    return key[:6] + "****" + key[-4:]


def as_int(value, default, low, high):
    try:
        num = int(value)
    except (TypeError, ValueError):
        return default
    return max(low, min(high, num))


class Store:
    """服务端小存储：Agent 配置 + 前端上送的接口 schema。"""

    def __init__(self):
        self._lock = threading.Lock()
        os.makedirs(AGENT_DIR, exist_ok=True)

    # ---- 基础读写 ----
    @staticmethod
    def _load(path, default):
        try:
            with open(path, "r", encoding="utf-8") as fp:
                return json.load(fp)
        except Exception:  # noqa: BLE001
            return default

    @staticmethod
    def _dump(path, obj):
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fp:
            json.dump(obj, fp, ensure_ascii=False, indent=2)
        os.replace(tmp, path)
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass

    # ---- 配置 ----
    def configs(self):
        with self._lock:
            data = self._load(CONFIG_FILE, [])
        return data if isinstance(data, list) else []

    def find_config(self, cid):
        for item in self.configs():
            if item.get("id") == cid:
                return item
        return None

    def upsert_config(self, payload):
        with self._lock:
            data = self._load(CONFIG_FILE, [])
            if not isinstance(data, list):
                data = []
            cid = str(payload.get("id") or "").strip()
            name = str(payload.get("name") or "").strip()
            key = str(payload.get("apiKey") or payload.get("api_key") or "").strip()
            base = str(payload.get("baseUrl") or payload.get("base_url") or "").strip()
            auth = str(payload.get("auth") or "Token").strip() or "Token"
            note = str(payload.get("note") or "").strip()
            if auth not in ("Token", "Bearer", "none"):
                raise ValueError("auth 只能是 Token / Bearer / none")
            if base and not base.lower().startswith(("http://", "https://")):
                raise ValueError("baseUrl 需要以 http:// 或 https:// 开头")
            base = base.rstrip("/") or "https://api.vidu.cn"

            existing = None
            if cid:
                for item in data:
                    if item.get("id") == cid:
                        existing = item
                        break
                if existing is None:
                    raise KeyError("配置不存在：%s" % cid)
            if existing is None:
                cid = "cfg_" + uuid.uuid4().hex[:8]
                existing = {"id": cid, "createdAt": int(time.time() * 1000)}
                data.append(existing)

            if not name:
                name = existing.get("name") or "Agent 配置"
            if not key:
                key = existing.get("apiKey") or ""
            if not key:
                raise ValueError("apiKey 不能为空")

            existing.update(
                {
                    "name": name,
                    "apiKey": key,
                    "baseUrl": base,
                    "auth": auth,
                    "note": note,
                    "updatedAt": int(time.time() * 1000),
                }
            )
            self._dump(CONFIG_FILE, data)
            return existing

    def delete_config(self, cid):
        with self._lock:
            data = self._load(CONFIG_FILE, [])
            if not isinstance(data, list):
                data = []
            rest = [x for x in data if x.get("id") != cid]
            if len(rest) == len(data):
                return False
            self._dump(CONFIG_FILE, rest)
            return True

    def public_configs(self):
        out = []
        for item in self.configs():
            out.append(
                {
                    "id": item.get("id"),
                    "name": item.get("name"),
                    "apiKey": mask_key(item.get("apiKey")),
                    "baseUrl": item.get("baseUrl"),
                    "auth": item.get("auth"),
                    "note": item.get("note"),
                    "updatedAt": item.get("updatedAt"),
                }
            )
        return out

    # ---- schema ----
    def schema(self):
        with self._lock:
            data = self._load(SCHEMA_FILE, None)
        if not data:
            data = self._load(SNAPSHOT_FILE, None)
        return data

    def save_schema(self, payload):
        with self._lock:
            self._dump(SCHEMA_FILE, payload)


STORE = Store()


# ---------------- 资产库：落盘与索引 ----------------

KIND_EXT = {
    "image": (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".avif"),
    "video": (".mp4", ".mov", ".webm", ".m4v"),
    "audio": (".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"),
}


def kind_of(ctype, url, hint=""):
    """按 Content-Type → 扩展名 → 前端提示的顺序判断媒体类型。"""
    ctype = (ctype or "").split(";")[0].strip().lower()
    if ctype.startswith("video/"):
        return "video"
    if ctype.startswith("image/"):
        return "image"
    if ctype.startswith("audio/"):
        return "audio"
    path = urllib.parse.urlparse(url).path.lower()
    for kind, exts in KIND_EXT.items():
        if path.endswith(exts):
            return kind
    hint = str(hint or "").lower()
    return hint if hint in KIND_EXT else "file"


def ext_of(ctype, url, kind):
    ctype = (ctype or "").split(";")[0].strip().lower()
    guess = mimetypes.guess_extension(ctype) if ctype else ""
    if guess in (".jpe", ".jpeg"):
        guess = ".jpg"
    if guess:
        return guess
    path = urllib.parse.urlparse(url).path.lower()
    for ext in KIND_EXT.get(kind, ()):
        if path.endswith(ext):
            return ext
    return {"image": ".jpg", "video": ".mp4", "audio": ".mp3"}.get(kind, ".bin")


def set_deep(obj, key, value):
    """字段名带点号（avatar.persona）时展开成嵌套对象，和前端 buildRequest 保持一致。"""
    parts = str(key).split(".")
    if len(parts) == 1:
        obj[key] = value
        return
    cur = obj
    for part in parts[:-1]:
        nxt = cur.get(part)
        if not isinstance(nxt, dict):
            nxt = {}
            cur[part] = nxt
        cur = nxt
    cur[parts[-1]] = value


def get_deep(obj, key):
    """先按字面 key 取，再按点号路径取，兼容 Agent 传嵌套对象。"""
    if not isinstance(obj, dict):
        return None
    if key in obj:
        return obj[key]
    cur = obj
    for part in str(key).split("."):
        if not isinstance(cur, dict) or part not in cur:
            return None
        cur = cur[part]
    return cur


def auth_header(cfg, override=""):
    """按配置和单接口覆盖生成 Authorization 头。"""
    if not cfg or not cfg.get("apiKey"):
        return None
    key = cfg["apiKey"]
    style = str(override or "").strip() or (cfg.get("auth") or "Token")
    if style == "none":
        return None
    if style == "raw":
        return key
    if style == "Bearer":
        return "Bearer " + key
    return "Token " + key


def host_is_local(host):
    """挡掉 localhost 与字面量内网 IP，避免把本机代理当成 SSRF 跳板。

    注意：不做 DNS 解析判断——开了代理 / fake-ip 的机器会把所有域名解析成
    198.18.x.x 这类保留地址，解析再判断会把正常外链全部误杀。
    """
    host = (host or "").strip().strip("[]").lower()
    if not host or host == "localhost" or host.endswith(".local"):
        return True
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        return False
    return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved


def download_to(url, dest, max_bytes=ASSET_MAX_BYTES):
    """把远程文件流式写到 dest，返回 (bytes, content_type)。"""
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("只支持 http / https 链接")
    if host_is_local(parsed.hostname):
        raise ValueError("不能下载本机或内网地址")
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; ViduConsole/1.1)",
            "Accept": "*/*",
        },
    )
    total = 0
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        ctype = resp.headers.get("Content-Type") or ""
        with open(dest, "wb") as fp:
            while True:
                chunk = resp.read(1 << 16)
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    raise ValueError("文件超过 %d MB 上限" % (max_bytes // (1024 * 1024)))
                fp.write(chunk)
    if total == 0:
        raise ValueError("下载到的文件是空的（链接可能已过期）")
    return total, ctype


class AssetStore:
    """生成资产的本地库：文件在 data/assets/，元数据在 data/assets.json。"""

    def __init__(self):
        self._lock = threading.Lock()
        os.makedirs(ASSET_DIR, exist_ok=True)

    def _load(self):
        data = Store._load(ASSET_INDEX, [])
        return data if isinstance(data, list) else []

    def _dump(self, data):
        Store._dump(ASSET_INDEX, data)

    def all(self):
        with self._lock:
            return self._load()

    def stats(self, items=None):
        items = items if items is not None else self.all()
        out = {"total": len(items), "video": 0, "image": 0, "audio": 0, "file": 0, "bytes": 0, "favorite": 0}
        for it in items:
            kind = it.get("type") or "file"
            out[kind] = out.get(kind, 0) + 1
            out["bytes"] += int(it.get("bytes") or 0)
            if it.get("favorite"):
                out["favorite"] += 1
        return out

    def import_items(self, items):
        """下载并入库。单个失败不影响其它，返回 added / skipped / errors。"""
        added, skipped, errors = [], [], []
        existing = self.all()
        seen = {str(it.get("sourceUrl") or "") for it in existing if it.get("sourceUrl")}

        ready = []
        for raw in items:
            if not isinstance(raw, dict):
                continue
            url = str(raw.get("url") or raw.get("sourceUrl") or "").strip()
            if not url:
                continue
            if url in seen:
                skipped.append({"url": url, "reason": "已存在"})
                continue
            hint = str(raw.get("type") or "").strip().lower()
            tmp = os.path.join(ASSET_DIR, ".part-" + uuid.uuid4().hex)
            try:
                size, ctype = download_to(url, tmp)
                kind = kind_of(ctype, url, hint)
                if kind not in KIND_EXT:
                    raise ValueError("无法识别文件类型（%s）" % (ctype or "未知"))
                ext = ext_of(ctype, url, kind)
                aid = "as_" + uuid.uuid4().hex[:10]
                fname = aid + ext
                os.replace(tmp, os.path.join(ASSET_DIR, fname))

                thumb = ""
                thumb_url = str(raw.get("coverUrl") or raw.get("thumbUrl") or "").strip()
                if kind == "video" and thumb_url:
                    ttmp = os.path.join(ASSET_DIR, ".part-" + uuid.uuid4().hex)
                    try:
                        _, tctype = download_to(thumb_url, ttmp, max_bytes=20 * 1024 * 1024)
                        text = ext_of(tctype, thumb_url, "image")
                        tname = aid + "-cover" + text
                        os.replace(ttmp, os.path.join(ASSET_DIR, tname))
                        thumb = tname
                    except Exception:  # noqa: BLE001
                        if os.path.exists(ttmp):
                            os.remove(ttmp)

                now = int(time.time() * 1000)
                rec = {
                    "id": aid,
                    "file": fname,
                    "thumb": thumb,
                    "type": kind,
                    "bytes": size,
                    "name": str(raw.get("name") or "").strip()[:80],
                    "tags": [str(t).strip()[:24] for t in (raw.get("tags") or []) if str(t).strip()][:12],
                    "favorite": bool(raw.get("favorite")),
                    "endpoint": str(raw.get("endpoint") or ""),
                    "endpointName": str(raw.get("endpointName") or ""),
                    "model": str(raw.get("model") or ""),
                    "taskId": str(raw.get("taskId") or ""),
                    "prompt": str(raw.get("prompt") or "")[:600],
                    "credits": raw.get("credits"),
                    "sourceUrl": url,
                    "createdAt": int(raw.get("createdAt") or now),
                    "importedAt": now,
                }
                ready.append(rec)
                seen.add(url)
            except Exception as exc:  # noqa: BLE001
                if os.path.exists(tmp):
                    try:
                        os.remove(tmp)
                    except OSError:
                        pass
                errors.append({"url": url, "error": str(exc)})

        if ready:
            with self._lock:
                data = self._load()
                have = {str(it.get("sourceUrl") or "") for it in data}
                for rec in ready:
                    if rec["sourceUrl"] in have:
                        skipped.append({"url": rec["sourceUrl"], "reason": "已存在"})
                        continue
                    data.append(rec)
                    added.append(rec)
                self._dump(data)
        return {"added": added, "skipped": skipped, "errors": errors}

    def update_meta(self, aid, patch):
        patch = patch if isinstance(patch, dict) else {}
        with self._lock:
            data = self._load()
            for it in data:
                if it.get("id") != aid:
                    continue
                if "name" in patch:
                    it["name"] = str(patch.get("name") or "").strip()[:80]
                if "tags" in patch:
                    tags = patch.get("tags") or []
                    it["tags"] = [str(t).strip()[:24] for t in tags if str(t).strip()][:12]
                if "favorite" in patch:
                    it["favorite"] = bool(patch.get("favorite"))
                it["updatedAt"] = int(time.time() * 1000)
                self._dump(data)
                return it
        return None

    def delete(self, ids):
        ids = [str(i) for i in ids if i]
        removed, files = [], []
        with self._lock:
            data = self._load()
            keep = []
            for it in data:
                if it.get("id") in ids:
                    removed.append(it.get("id"))
                    for key in ("file", "thumb"):
                        name = it.get(key)
                        if name:
                            files.append(os.path.join(ASSET_DIR, os.path.basename(name)))
                else:
                    keep.append(it)
            if removed:
                self._dump(keep)
        for path in files:
            try:
                os.remove(path)
            except OSError:
                pass
        return removed


ASSETS = AssetStore()


def human_bytes(num):
    num = float(num or 0)
    for unit in ("B", "KB", "MB", "GB"):
        if num < 1024 or unit == "GB":
            return "%.0f %s" % (num, unit) if unit == "B" else "%.1f %s" % (num, unit)
        num /= 1024
    return "%.1f GB" % num


class Handler(SimpleHTTPRequestHandler):
    server_version = "ViduConsole/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC_DIR, **kwargs)

    # ---------- 基础工具 ----------
    def _send_json(self, code, obj):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        # 只在同源请求时回 CORS 头，避免任意网页读取本机接口
        origin = self.headers.get("Origin")
        if origin and self._origin_ok():
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(raw)

    def _origin_ok(self):
        """同源判定：Origin 必须与 Host 一致；无 Origin（curl / Agent 进程）放行。"""
        origin = self.headers.get("Origin")
        if not origin:
            return True
        host = (self.headers.get("Host") or "").strip()
        if not host:
            return False
        return origin.rstrip("/") in ("http://" + host, "https://" + host)

    def _guard(self):
        if self._origin_ok():
            return True
        self._send_json(403, {"ok": False, "error": "仅允许同源页面或本机进程调用"})
        return False

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        raw = self.rfile.read(length) if length else b""
        if not raw:
            return {}, None
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:  # noqa: BLE001
            return None, "请求体不是合法 JSON"
        if not isinstance(data, dict):
            return None, "请求体需要是 JSON 对象"
        return data, None

    def end_headers(self):
        if not self.path.startswith("/api/") and not self.path.startswith(MEDIA_PREFIX):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        log("%s %s" % (self.command, fmt % args))

    @property
    def base_url(self):
        return "http://%s:%d" % (HOST, self.server.server_address[1])

    # ---------- 路由 ----------
    def do_OPTIONS(self):
        if not self._origin_ok():
            self.send_response(403)
            self.end_headers()
            return
        self.send_response(204)
        origin = self.headers.get("Origin")
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)
        if path.startswith(MEDIA_PREFIX):
            return self._serve_media(path[len(MEDIA_PREFIX):])
        if path == "/api/health":
            return self._send_json(
                200,
                {
                    "ok": True,
                    "service": "vidu-console",
                    "version": AGENT_VERSION,
                    "agent": True,
                    "endpoints": len((STORE.schema() or {}).get("endpoints") or []),
                    "assets": len(ASSETS.all()),
                },
            )
        if not self._guard():
            return
        if path == "/api/agent":
            return self.agent_manifest()
        if path == "/api/assets":
            return self.assets_list(query)
        if path == "/api/agent/endpoints":
            return self.agent_endpoints()
        if path == "/api/agent/schema":
            return self.agent_schema()
        if path == "/api/agent/configs":
            return self._send_json(200, {"ok": True, "configs": STORE.public_configs()})
        if path == "/api/agent/logs":
            return self._send_json(200, {"ok": True, "logs": LOGS[-50:][::-1]})
        if path.startswith("/api/agent/task/"):
            task_id = urllib.parse.unquote(path[len("/api/agent/task/"):])
            if not task_id:
                return self._send_json(400, {"ok": False, "error": "缺少任务 ID"})
            try:
                cfg = self._pick_config({"configId": (query.get("configId") or [""])[0]})
            except KeyError as exc:
                return self._send_json(404, {"ok": False, "error": str(exc).strip("'\"")})
            return self._send_json(200, self._poll_task(cfg, task_id, 0, 5, 0))
        if path == "/AGENT.md":
            return self.serve_agent_doc()
        return super().do_GET()

    # ---------- 资产库 ----------
    def assets_list(self, query):
        items = ASSETS.all()
        items.sort(key=lambda it: int(it.get("createdAt") or 0), reverse=True)
        return self._send_json(
            200,
            {
                "ok": True,
                "count": len(items),
                "stats": ASSETS.stats(items),
                "statsText": human_bytes(ASSETS.stats(items)["bytes"]),
                "assets": items,
            },
        )

    def assets_import(self):
        payload, err = self._read_json()
        if err:
            return self._send_json(400, {"ok": False, "error": err})
        items = payload.get("items")
        if isinstance(payload.get("url"), str):
            items = [payload]
        if not isinstance(items, list) or not items:
            return self._send_json(400, {"ok": False, "error": "需要 items 数组，或直接给 url"})
        if len(items) > 30:
            return self._send_json(400, {"ok": False, "error": "一次最多导入 30 个文件"})
        result = ASSETS.import_items(items)
        log(
            "资产入库：新增 %d，跳过 %d，失败 %d"
            % (len(result["added"]), len(result["skipped"]), len(result["errors"]))
        )
        return self._send_json(
            200,
            {
                "ok": bool(result["added"]) or not result["errors"],
                "added": result["added"],
                "skipped": result["skipped"],
                "errors": result["errors"],
                "stats": ASSETS.stats(),
            },
        )

    def assets_meta(self):
        payload, err = self._read_json()
        if err:
            return self._send_json(400, {"ok": False, "error": err})
        aid = str(payload.get("id") or "").strip()
        if not aid:
            return self._send_json(400, {"ok": False, "error": "缺少 id"})
        item = ASSETS.update_meta(aid, payload)
        if item is None:
            return self._send_json(404, {"ok": False, "error": "资产不存在：%s" % aid})
        return self._send_json(200, {"ok": True, "asset": item})

    def assets_delete(self, query):
        raw = (query.get("ids") or query.get("id") or [""])[0]
        ids = [x for x in (s.strip() for s in raw.split(",")) if x]
        if not ids:
            return self._send_json(400, {"ok": False, "error": "缺少 ids 参数（逗号分隔）"})
        removed = ASSETS.delete(ids)
        return self._send_json(
            200,
            {"ok": True, "deleted": removed, "count": len(removed), "stats": ASSETS.stats()},
        )

    def _serve_media(self, name):
        name = os.path.basename(urllib.parse.unquote(name))
        path = os.path.join(ASSET_DIR, name)
        if not name or not os.path.isfile(path):
            return self._send_json(404, {"ok": False, "error": "资产文件不存在"})
        return self._send_file(path)

    def _send_file(self, path):
        size = os.path.getsize(path)
        if size <= 0:
            return self._send_json(404, {"ok": False, "error": "文件为空"})
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        start, end, code = 0, size - 1, 200
        header = self.headers.get("Range") or ""
        if header.startswith("bytes="):
            spec = header[6:].split(",")[0].strip()
            try:
                first, _, last = spec.partition("-")
                if first:
                    start = int(first)
                    end = int(last) if last else size - 1
                elif last:
                    start = max(0, size - int(last))
                code = 206
            except ValueError:
                start, end, code = 0, size - 1, 200
            if start >= size or start > end:
                self.send_response(416)
                self.send_header("Content-Range", "bytes */%d" % size)
                self.end_headers()
                return
            end = min(end, size - 1)
        length = end - start + 1
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "public, max-age=31536000")
        if code == 206:
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
        self.end_headers()
        with open(path, "rb") as fp:
            fp.seek(start)
            remaining = length
            while remaining > 0:
                chunk = fp.read(min(1 << 16, remaining))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    return
                remaining -= len(chunk)

    def serve_agent_doc(self):
        path = os.path.join(BASE_DIR, "AGENT.md")
        try:
            with open(path, "r", encoding="utf-8") as fp:
                raw = fp.read().encode("utf-8")
        except OSError:
            return self._send_json(404, {"ok": False, "error": "找不到 AGENT.md"})
        self.send_response(200)
        self.send_header("Content-Type", "text/markdown; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_DELETE(self):
        if not self._guard():
            return
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/assets":
            return self.assets_delete(urllib.parse.parse_qs(parsed.query))
        if parsed.path == "/api/agent/configs":
            cid = (urllib.parse.parse_qs(parsed.query).get("id") or [""])[0]
            if not cid:
                return self._send_json(400, {"ok": False, "error": "缺少 id 参数"})
            ok = STORE.delete_config(cid)
            return self._send_json(
                200 if ok else 404, {"ok": ok, "deleted": cid if ok else None}
            )
        return self._send_json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path == "/api/proxy":
            if not self._guard():
                return
            return self.handle_proxy()
        if not self._guard():
            return
        if path == "/api/assets/import":
            return self.assets_import()
        if path == "/api/assets/meta":
            return self.assets_meta()
        if path == "/api/agent/schema":
            return self.agent_schema_upload()
        if path == "/api/agent/configs":
            return self.agent_config_save()
        if path == "/api/agent/call":
            return self.agent_call()
        if path == "/api/agent/run":
            return self.agent_run()
        if path == "/api/agent/task":
            return self.agent_task()
        self._send_json(404, {"ok": False, "error": "not found"})

    # ---------- Agent：能力清单 ----------
    def agent_manifest(self):
        schema = STORE.schema() or {}
        endpoints = schema.get("endpoints") or []
        return self._send_json(
            200,
            {
                "name": "vidu-console-agent-api",
                "version": AGENT_VERSION,
                "description": "Vidu 开放平台本地调试台的 Agent 操作接口。Agent 可直接创建任务、轮询结果、管理 API 配置，无需浏览器。",
                "baseUrl": self.base_url,
                "scope": "仅监听 127.0.0.1，无远程鉴权；请勿把本服务暴露到公网",
                "auth": "Agent API 本身不需要鉴权。调用 Vidu 时由服务端注入 Authorization 头。",
                "docs": {
                    "agent": "AGENT.md",
                    "readme": "README.md",
                    "browser": self.base_url + "/",
                },
                "order": [
                    "GET /api/agent/endpoints 选择接口",
                    "POST /api/agent/configs 写入 API Key（也可在网页里配好）",
                    "POST /api/agent/run 创建任务并等待结果",
                ],
                "endpoints": [
                    {
                        "method": "GET",
                        "path": "/api/agent",
                        "desc": "本清单（自描述，建议 Agent 首次调用）",
                    },
                    {
                        "method": "GET",
                        "path": "/api/agent/endpoints",
                        "desc": "接口目录：id / 分组 / 方法 / 路径 / 必填字段",
                    },
                    {
                        "method": "GET",
                        "path": "/api/agent/schema",
                        "desc": "完整 schema：每个接口的字段类型、默认值、取值范围、示例",
                    },
                    {
                        "method": "POST",
                        "path": "/api/agent/schema",
                        "desc": "调试台页面启动时自动上送运行时 schema（一般无需手动调用）",
                    },
                    {
                        "method": "GET",
                        "path": "/api/agent/configs",
                        "desc": "列出服务端保存的 API 配置（Key 已脱敏）",
                    },
                    {
                        "method": "POST",
                        "path": "/api/agent/configs",
                        "desc": "新增或更新配置：{name, apiKey, baseUrl, auth, note}",
                    },
                    {
                        "method": "DELETE",
                        "path": "/api/agent/configs?id=cfg_xxx",
                        "desc": "删除配置",
                    },
                    {
                        "method": "POST",
                        "path": "/api/agent/call",
                        "desc": "调用任意接口一次：{endpoint|path, params, configId}",
                    },
                    {
                        "method": "POST",
                        "path": "/api/agent/task",
                        "desc": "轮询一次任务：{taskId, configId}",
                    },
                    {
                        "method": "POST",
                        "path": "/api/agent/run",
                        "desc": "创建 + 等待终态（含视频 URL）：{endpoint, params, configId, wait, timeout}",
                    },
                    {
                        "method": "GET",
                        "path": "/api/agent/logs",
                        "desc": "最近 50 条 Agent 调用记录",
                    },
                    {
                        "method": "POST",
                        "path": "/api/assets/import",
                        "desc": "把生成结果下载到本机资产库：{items:[{url,type,coverUrl,taskId,endpoint,model,prompt,credits,tags}]}",
                    },
                    {
                        "method": "GET",
                        "path": "/api/assets",
                        "desc": "资产列表（含统计）：视频 / 图片 / 音频分类",
                    },
                    {
                        "method": "POST",
                        "path": "/api/assets/meta",
                        "desc": "改资产名称 / 标签 / 收藏：{id, name, tags, favorite}",
                    },
                    {
                        "method": "DELETE",
                        "path": "/api/assets?ids=as_x,as_y",
                        "desc": "删除资产（同时删本地文件）",
                    },
                ],
                "examples": [
                    {
                        "title": "文生视频并等待结果",
                        "request": {
                            "method": "POST",
                            "url": self.base_url + "/api/agent/run",
                            "body": {
                                "endpoint": "text2video",
                                "configId": "cfg_xxxxxxxx",
                                "params": {
                                    "model": "viduq2",
                                    "prompt": "一只橘猫蹲在窗台上，阳光穿过玻璃，镜头缓慢推近",
                                    "duration": 5,
                                    "resolution": "720p",
                                },
                                "wait": True,
                                "timeout": 300,
                            },
                        },
                    },
                    {
                        "title": "只创建任务，稍后自己轮询",
                        "request": {
                            "method": "POST",
                            "url": self.base_url + "/api/agent/call",
                            "body": {
                                "endpoint": "img2video",
                                "params": {
                                    "model": "viduq2",
                                    "images": ["https://example.com/a.png"],
                                    "prompt": "镜头缓慢推近",
                                },
                            },
                        },
                    },
                    {
                        "title": "数字人（文本驱动）",
                        "request": {
                            "method": "POST",
                            "url": self.base_url + "/api/agent/run",
                            "body": {
                                "endpoint": "avatar-s2",
                                "params": {
                                    "image": ["https://example.com/portrait.png"],
                                    "text": "大家好，欢迎来到直播间。",
                                    "voice": "female-shaonv",
                                    "watermark": False,
                                },
                                "wait": True,
                            },
                        },
                    },
                ],
                "notes": [
                    "字段名与 Vidu 官方一致（snake_case），endpoint 只是本工具的接口 id。",
                    "jsonstr 类型的字段（如数字人 timeline）可以直接传对象，服务端会序列化成字符串。",
                    "单值图片字段（数字人 image）传数组时自动取第一张，兼容视频接口的写法。",
                    "生成结果是异步任务，run 会轮询到 success/failed；结果 URL 24 小时过期。",
                ],
                "schemaUpdatedAt": schema.get("generatedAt"),
                "endpointCount": len(endpoints),
            },
        )

    def agent_endpoints(self):
        schema = STORE.schema()
        if not schema or not schema.get("endpoints"):
            return self._send_json(
                409,
                {
                    "ok": False,
                    "error": "还没有接口 schema。请先打开一次调试台页面（会自动同步），或确认 public/agent-schema.json 存在。",
                },
            )
        items = []
        for ep in schema["endpoints"]:
            required = [f.get("label") or f.get("k") for f in ep.get("fields") or [] if f.get("req")]
            required += [p.get("label") or p.get("k") for p in ep.get("pathParams") or [] if p.get("req")]
            items.append(
                {
                    "id": ep.get("id"),
                    "group": ep.get("group"),
                    "name": ep.get("name"),
                    "method": ep.get("method"),
                    "path": ep.get("path"),
                    "desc": ep.get("desc"),
                    "required": required,
                }
            )
        groups = schema.get("groups") or []
        return self._send_json(
            200,
            {
                "ok": True,
                "count": len(items),
                "groups": groups,
                "endpoints": items,
                "schemaUpdatedAt": schema.get("generatedAt"),
            },
        )

    def agent_schema(self):
        schema = STORE.schema()
        if not schema:
            return self._send_json(
                409,
                {
                    "ok": False,
                    "error": "还没有接口 schema。请先打开一次调试台页面，或在 public/agent-schema.json 放置快照。",
                },
            )
        return self._send_json(200, schema)

    def agent_schema_upload(self):
        payload, err = self._read_json()
        if err:
            return self._send_json(400, {"ok": False, "error": err})
        endpoints = payload.get("endpoints")
        if not isinstance(endpoints, list) or not endpoints:
            return self._send_json(400, {"ok": False, "error": "schema 缺少 endpoints 数组"})
        payload.setdefault("generatedAt", time.strftime("%Y-%m-%dT%H:%M:%S"))
        payload["uploadedAt"] = int(time.time() * 1000)
        STORE.save_schema(payload)
        log("schema 已同步：%d 个接口" % len(endpoints))
        return self._send_json(200, {"ok": True, "endpoints": len(endpoints)})

    # ---------- Agent：配置 ----------
    def agent_config_save(self):
        payload, err = self._read_json()
        if err:
            return self._send_json(400, {"ok": False, "error": err})
        try:
            item = STORE.upsert_config(payload)
        except KeyError as exc:
            return self._send_json(404, {"ok": False, "error": str(exc).strip("'\"")})
        except ValueError as exc:
            return self._send_json(400, {"ok": False, "error": str(exc)})
        return self._send_json(
            200,
            {
                "ok": True,
                "config": {
                    "id": item["id"],
                    "name": item["name"],
                    "apiKey": mask_key(item["apiKey"]),
                    "baseUrl": item["baseUrl"],
                    "auth": item["auth"],
                },
            },
        )

    def _pick_config(self, body):
        cid = str(body.get("configId") or body.get("config_id") or "").strip()
        if cid:
            cfg = STORE.find_config(cid)
            if cfg:
                return cfg
            raise KeyError("配置不存在：%s（先 GET /api/agent/configs 查看）" % cid)
        direct_key = str(body.get("apiKey") or body.get("api_key") or "").strip()
        if direct_key:
            return {
                "id": None,
                "name": "临时 Key",
                "apiKey": direct_key,
                "baseUrl": str(body.get("baseUrl") or "https://api.vidu.cn"),
                "auth": str(body.get("auth") or "Token"),
            }
        configs = STORE.configs()
        if configs:
            return configs[0]
        raise KeyError("还没有 API 配置：请先 POST /api/agent/configs 写入 apiKey，或在网页里新增配置")

    # ---------- Agent：调用 ----------
    def agent_call(self):
        payload, err = self._read_json()
        if err:
            return self._send_json(400, {"ok": False, "error": err})
        try:
            result = self._do_call(payload)
        except KeyError as exc:
            return self._send_json(404, {"ok": False, "error": str(exc).strip("'\"")})
        except ValueError as exc:
            return self._send_json(400, {"ok": False, "error": str(exc)})
        return self._send_json(200, result)

    def _do_call(self, payload):
        schema = STORE.schema() or {}
        endpoint_id = str(payload.get("endpoint") or payload.get("id") or "").strip()
        params = payload.get("params") or {}
        if not isinstance(params, dict):
            raise ValueError("params 需要是 JSON 对象")

        ep = None
        if endpoint_id:
            for item in schema.get("endpoints") or []:
                if item.get("id") == endpoint_id:
                    ep = item
                    break
            if ep is None:
                raise ValueError(
                    "未知接口 id：%s（可用 GET /api/agent/endpoints 查看，例如 text2video）" % endpoint_id
                )
        else:
            path = str(payload.get("path") or "").strip()
            if not path.startswith("/"):
                raise ValueError("需要提供 endpoint（接口 id）或 path（以 / 开头）")
            ep = {
                "id": path,
                "name": path,
                "method": str(payload.get("method") or "POST").upper(),
                "path": path,
                "fields": [],
                "pathParams": [],
            }

        cfg = self._pick_config(payload)
        built = self._build_request(ep, params, cfg)
        if built["missing"]:
            raise ValueError("缺少必填参数：" + "、".join(built["missing"]))

        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        auth_value = auth_header(cfg, params.get("__auth"))
        if auth_value:
            headers["Authorization"] = auth_value

        started = time.time()
        resp = self._forward(built["url"], built["method"], headers, built["body"])
        resp["elapsedMs"] = int((time.time() - started) * 1000)
        resp["request"] = {
            "endpoint": ep.get("id"),
            "method": built["method"],
            "url": built["url"],
            "body": built["body"],
            "configId": cfg.get("id"),
            "configName": cfg.get("name"),
        }
        resp["ok"] = bool(resp.get("ok")) and 200 <= int(resp.get("status") or 0) < 300
        try:
            resp["json"] = json.loads(resp.get("body") or "")
        except Exception:  # noqa: BLE001
            resp["json"] = None
        body_data = resp.get("json") if isinstance(resp.get("json"), dict) else {}
        if body_data.get("task_id"):
            resp["taskId"] = body_data["task_id"]
        LOGS.append(
            {
                "at": int(time.time() * 1000),
                "source": "agent",
                "endpoint": ep.get("id"),
                "method": built["method"],
                "url": built["url"],
                "status": resp.get("status"),
                "elapsedMs": resp["elapsedMs"],
                "taskId": resp.get("taskId"),
            }
        )
        return resp

    def _build_request(self, ep, params, cfg):
        path = str(ep.get("path") or "")
        missing = []
        for p in ep.get("pathParams") or []:
            raw = str(params.get(p.get("k"), "") or "").strip()
            if not raw and p.get("req"):
                missing.append(p.get("label") or p.get("k"))
            path = path.replace("{" + str(p.get("k")) + "}", urllib.parse.quote(raw))

        query = []
        body = {}
        has_body = False
        # 路径参数已经拼进 URL，不能再当作 query / body 透传一遍
        known = {str(p.get("k")) for p in (ep.get("pathParams") or [])}
        cond_missing = []
        cond_filled = 0

        for f in ep.get("fields") or []:
            key = f.get("k")
            known.add(key)
            if f.get("uiOnly"):
                continue
            value = get_deep(params, key)
            empty = value is None or value == "" or (
                isinstance(value, list) and not value
            )
            if empty:
                if f.get("req"):
                    label = f.get("label") or key
                    if f.get("conditional"):
                        cond_missing.append(label)
                    else:
                        missing.append(label)
                continue

            if f.get("conditional"):
                cond_filled += 1

            ftype = f.get("type")
            if ftype == "number" and not isinstance(value, bool):
                try:
                    num = float(value)
                    value = int(num) if num == int(num) else num
                except (TypeError, ValueError):
                    raise ValueError("字段 %s 需要数字" % key)
            elif ftype == "bool":
                if isinstance(value, str):
                    if value.lower() == "true":
                        value = True
                    elif value.lower() == "false":
                        value = False
                    else:
                        raise ValueError("字段 %s 需要 true / false" % key)
            elif ftype == "jsonstr":
                if not isinstance(value, str):
                    value = json.dumps(value, ensure_ascii=False)
            elif ftype == "json":
                if isinstance(value, str):
                    try:
                        value = json.loads(value)
                    except Exception:  # noqa: BLE001
                        raise ValueError("字段 %s 不是合法 JSON" % key)
            elif ftype == "images" and f.get("single"):
                if isinstance(value, list):
                    value = value[0] if value else ""
            elif ftype == "chips":
                value = value if isinstance(value, list) else [value]

            if f.get("in") == "query":
                query.append((key, str(value)))
            else:
                set_deep(body, key, value)
                has_body = True

        # schema 外的字段原样透传，方便试新参数（含点号的仍按嵌套展开）
        for key, value in params.items():
            if key in known or value is None or value == "" or str(key).startswith("__"):
                continue
            if ep.get("method") == "GET":
                query.append((key, str(value)))
            else:
                set_deep(body, key, value)
                has_body = True

        base = ((cfg or {}).get("baseUrl") or "https://api.vidu.cn").rstrip("/")
        url = base + path
        if query:
            url += "?" + urllib.parse.urlencode(query)

        if cond_missing and not cond_filled:
            missing.append("（%s 至少填一个）" % " / ".join(cond_missing))

        method = str(ep.get("method") or "POST").upper()
        return {
            "url": url,
            "method": method,
            "body": None if method in ("GET", "HEAD") else (body if has_body else {}),
            "missing": missing,
        }

    # ---------- Agent：任务 ----------
    def agent_task(self):
        payload, err = self._read_json()
        if err:
            return self._send_json(400, {"ok": False, "error": err})
        task_id = str(payload.get("taskId") or payload.get("task_id") or "").strip()
        if not task_id:
            return self._send_json(400, {"ok": False, "error": "缺少 taskId"})
        try:
            cfg = self._pick_config(payload)
        except KeyError as exc:
            return self._send_json(404, {"ok": False, "error": str(exc).strip("'\"")})
        wait = payload.get("wait") is True
        timeout = as_int(payload.get("timeout"), 0, 0, 900)
        if wait:
            return self._send_json(200, self._poll_task(cfg, task_id, 0, 5, timeout))
        return self._send_json(200, self._query_once(cfg, task_id))

    def agent_run(self):
        payload, err = self._read_json()
        if err:
            return self._send_json(400, {"ok": False, "error": err})
        try:
            created = self._do_call(payload)
        except KeyError as exc:
            return self._send_json(404, {"ok": False, "error": str(exc).strip("'\"")})
        except ValueError as exc:
            return self._send_json(400, {"ok": False, "error": str(exc)})

        task_id = created.get("taskId")
        wait = payload.get("wait") is not False
        created_json = created.get("json") if isinstance(created.get("json"), dict) else {}
        if not task_id or not wait:
            result = {
                "ok": created.get("ok"),
                "created": created,
                "taskId": task_id,
                "state": created_json.get("state"),
                "waited": False,
            }
            if not task_id and not created.get("ok"):
                result["status"] = created.get("status")
                result["error"] = created.get("error") or (
                    "创建任务失败：HTTP %s %s"
                    % (created.get("status"), created.get("statusText") or "")
                ).strip()
            return self._send_json(200, result)

        cfg = self._pick_config(payload)
        timeout = as_int(payload.get("timeout"), 300, 30, 900)
        interval = as_int(payload.get("interval"), 5, 3, 15)
        polled = self._poll_task(cfg, task_id, 0, interval, timeout)
        return self._send_json(
            200,
            {
                "ok": polled.get("state") == "success",
                "taskId": task_id,
                "state": polled.get("state"),
                "progress": polled.get("progress"),
                "credits": polled.get("credits"),
                "creations": polled.get("creations") or [],
                "errCode": polled.get("errCode"),
                "polls": polled.get("polls"),
                "elapsedMs": polled.get("elapsedMs"),
                "timedOut": polled.get("timedOut"),
                "created": created,
                "result": polled.get("json"),
            },
        )

    def _query_once(self, cfg, task_id):
        base = (cfg.get("baseUrl") or "https://api.vidu.cn").rstrip("/")
        url = base + TASK_URL.format(id=urllib.parse.quote(str(task_id)))
        headers = {"Accept": "application/json"}
        auth_value = auth_header(cfg)
        if auth_value:
            headers["Authorization"] = auth_value
        resp = self._forward(url, "GET", headers, None)
        try:
            data = json.loads(resp.get("body") or "")
        except Exception:  # noqa: BLE001
            data = None
        state = data.get("state") if isinstance(data, dict) else None
        return {
            "ok": resp.get("status") == 200,
            "taskId": task_id,
            "state": state,
            "progress": data.get("progress") if isinstance(data, dict) else None,
            "credits": data.get("credits") if isinstance(data, dict) else None,
            "creations": (data.get("creations") or []) if isinstance(data, dict) else [],
            "errCode": data.get("err_code") if isinstance(data, dict) else None,
            "json": data,
            "status": resp.get("status"),
        }

    def _poll_task(self, cfg, task_id, _unused=0, interval=5, timeout=300):
        started = time.time()
        deadline = started + timeout if timeout else started
        polls = 0
        last = {}
        while True:
            time.sleep(interval if polls else 0)
            last = self._query_once(cfg, task_id)
            polls += 1
            state = str(last.get("state") or "")
            if state in ("success", "failed", "canceled", "cancelled"):
                break
            if timeout and time.time() >= deadline:
                break
            # 失败但没给 state 的情况（例如 404 / 鉴权失败）直接退出
            if last.get("status") not in (200, None) and state == "":
                break
        timed_out = bool(timeout) and last.get("state") not in (
            "success",
            "failed",
            "canceled",
            "cancelled",
        )
        LOGS.append(
            {
                "at": int(time.time() * 1000),
                "source": "agent.poll",
                "taskId": task_id,
                "state": last.get("state"),
                "polls": polls,
                "elapsedMs": int((time.time() - started) * 1000),
            }
        )
        last["polls"] = polls
        last["elapsedMs"] = int((time.time() - started) * 1000)
        last["timedOut"] = timed_out
        return last

    # ---------- HTTP 转发 ----------
    def _forward(self, url, method, headers, body):
        host = urllib.parse.urlparse(url).hostname or ""
        if host not in ALLOWED_HOSTS:
            return {
                "ok": False,
                "status": 0,
                "statusText": "Blocked",
                "headers": {},
                "body": "",
                "elapsedMs": 0,
                "error": "为安全起见，只允许访问 %s，当前为 %s"
                % (" / ".join(ALLOWED_HOSTS), host or "未知域名"),
            }

        data = None
        if body is not None and method not in ("GET", "HEAD"):
            if isinstance(body, str):
                data = body.encode("utf-8")
            else:
                data = json.dumps(body, ensure_ascii=False).encode("utf-8")

        req = urllib.request.Request(url, data=data, method=method)
        has_auth = False
        for key, value in (headers or {}).items():
            low = str(key).lower()
            if low in ("host", "content-length", "connection", "accept-encoding"):
                continue
            if low == "authorization":
                has_auth = True
            req.add_header(key, str(value))
        if data is not None and not req.has_header("Content-type"):
            req.add_header("Content-Type", "application/json")
        if not has_auth:
            req.add_header("Authorization", "")

        started = time.time()
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                text = resp.read().decode("utf-8", "replace")
                elapsed = int((time.time() - started) * 1000)
                log("→ %s %s [%s] %dms" % (method, url, resp.status, elapsed))
                return {
                    "ok": True,
                    "status": resp.status,
                    "statusText": resp.reason or "",
                    "headers": dict(resp.headers),
                    "body": text,
                    "elapsedMs": elapsed,
                }
        except urllib.error.HTTPError as exc:
            text = exc.read().decode("utf-8", "replace")
            elapsed = int((time.time() - started) * 1000)
            log("→ %s %s [%s] %dms" % (method, url, exc.code, elapsed))
            return {
                "ok": False,
                "status": exc.code,
                "statusText": exc.reason or "",
                "headers": dict(exc.headers or {}),
                "body": text,
                "elapsedMs": elapsed,
            }
        except urllib.error.URLError as exc:
            log("✗ %s %s 网络错误: %s" % (method, url, exc.reason))
            return {
                "ok": False,
                "status": 0,
                "statusText": "Network Error",
                "headers": {},
                "body": "",
                "elapsedMs": int((time.time() - started) * 1000),
                "error": "无法连接到 %s（%s）" % (host, exc.reason),
            }
        except Exception as exc:  # noqa: BLE001
            log("✗ %s %s 异常: %s" % (method, url, exc))
            return {
                "ok": False,
                "status": 0,
                "statusText": "Proxy Error",
                "headers": {},
                "body": "",
                "elapsedMs": int((time.time() - started) * 1000),
                "error": str(exc),
            }

    def handle_proxy(self):
        payload, err = self._read_json()
        if err:
            return self._send_json(400, {"ok": False, "error": "代理请求体不是合法 JSON"})
        url = (payload.get("url") or "").strip()
        method = (payload.get("method") or "GET").upper()
        headers = payload.get("headers") or {}
        body = payload.get("body")
        if not url.lower().startswith(("http://", "https://")):
            return self._send_json(400, {"ok": False, "error": "无效的请求地址"})
        return self._send_json(200, self._forward(url, method, headers, body))


def pick_port(preferred):
    for port in range(preferred, preferred + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((HOST, port))
                return port
            except OSError:
                continue
    raise SystemExit("端口 %d-%d 都被占用，请设置 PORT 环境变量" % (preferred, preferred + 19))


def main():
    if not os.path.isdir(PUBLIC_DIR):
        raise SystemExit("找不到 public 目录：%s" % PUBLIC_DIR)
    port = pick_port(DEFAULT_PORT)
    httpd = ThreadingHTTPServer((HOST, port), Handler)
    print("")
    print("  Vidu API 调试台已启动")
    print("  →  页面      http://%s:%d" % (HOST, port))
    print("  →  Agent API http://%s:%d/api/agent" % (HOST, port))
    print("  按 Ctrl+C 停止")
    print("")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    sys.exit(main())
