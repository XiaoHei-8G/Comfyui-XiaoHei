"""Prompt Presets 的后端路由（1:1 照抄 Pixaroma，MIT，只换前缀与资源根）。

- GET  /xh/prompt_presets/api/prompt_presets        读官方库 + 用户库
- POST /xh/prompt_presets/api/prompt_presets/save   保存用户库（JSON + rev 冲突检测）
- GET  /xh/prompt_presets/api/asset?path=...        伺服随包 avif 预览图（路径越界拦截）
"""
import os
import re

from aiohttp import web
from server import PromptServer

from . import _prompt_presets_helpers as _pph

XH_ASSETS_DIR = os.path.realpath(
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "assets")
)
_VENDOR_PATH_RE = re.compile(r"^[A-Za-z0-9_\-./]+$")


def _no_store():
    return {"Cache-Control": "no-store"}


def _rel_is_rooted(rel):
    """//host/share/x.png 或绝对路径绝不进 realpath。"""
    return rel.startswith("//") or os.path.isabs(rel)


def register_routes():
    if getattr(PromptServer.instance, "_xh_prompt_presets_routes_done", False):
        return
    routes = PromptServer.instance.routes

    @routes.get("/xh/prompt_presets/api/prompt_presets")
    async def api_prompt_presets(request):
        try:
            user, ok = _pph.read_user_checked()
            return web.json_response(
                {"ours": _pph.load_ours(), "user": user, "userError": not ok},
                headers=_no_store(),
            )
        except Exception as e:
            return web.json_response(
                {"ours": {"categories": [], "presets": []}, "user": _pph.empty_user(),
                 "userError": True, "error": str(e)},
                headers=_no_store(),
            )

    @routes.post("/xh/prompt_presets/api/prompt_presets/save")
    async def api_prompt_presets_save(request):
        if request.content_type != "application/json":
            return web.json_response({"ok": False, "message": "请发送 JSON"}, status=415, headers=_no_store())
        try:
            body = await request.json()
        except Exception:
            body = None
        if not isinstance(body, dict) or not isinstance(body.get("data"), dict):
            return web.json_response({"ok": False, "message": "请求格式不正确"}, status=400, headers=_no_store())
        try:
            ok, message, rev, conflict = _pph.save_user(body["data"], body.get("rev"))
        except Exception as e:
            ok, message, rev, conflict = False, "保存预设失败（%s）。" % type(e).__name__, 0, False
        return web.json_response(
            {"ok": bool(ok), "message": message, "rev": rev, "conflict": bool(conflict)},
            headers=_no_store(),
        )

    @routes.get("/xh/prompt_presets/api/asset")
    async def serve_preset_asset(request):
        rel = request.query.get("path", "")
        if not rel or ".." in rel.split("/") or not _VENDOR_PATH_RE.match(rel) or _rel_is_rooted(rel):
            return web.Response(status=400)
        file_path = os.path.realpath(os.path.join(XH_ASSETS_DIR, rel))
        if not file_path.startswith(XH_ASSETS_DIR + os.sep):
            return web.Response(status=403)
        if not os.path.isfile(file_path):
            return web.Response(status=404)
        # Windows Python 的 mimetypes 表不一定认识 .avif，显式声明。
        if file_path.lower().endswith(".avif"):
            return web.FileResponse(file_path, headers={"Content-Type": "image/avif"})
        return web.FileResponse(file_path)

    PromptServer.instance._xh_prompt_presets_routes_done = True
