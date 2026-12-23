# ---------------------------------------------------------------------------
# H3 Ripple / WepeNerd 1:1 复刻件（MIT, Copyright (c) 2026 WepeNerd）
#   原包：https://github.com/WepeNerd/ComfyUI-WepeNerd ，许可见 LICENSE-WepeNerd-MIT.txt
#   本目录所有 .py 为原包物理拷贝，逻辑一字未改；仅替换了 class_type / 路由前缀。
#   class_type 统一加 XH_ 前缀，避免与同时安装的原版节点抢注册。
#   前端在 web/xh_wepenerd/（扩展名 XH.WN.*，路由 /xh/wn/*）。
#    例外：long_ripple_core.py / long_ripple_node.py 是 **XiaoHei 自研**（长镜头分块节点），
#     不是原包拷贝；它们只是复用本目录的 WN_RippleApply 链，放在这里便于相对导入。
#   2026-12-23 瘦身：按用户拍板只留 Ripple 主链路（含从帧序列）+ 图像液化 + Sigma 曲线 + 保存视频；
#     加载视频·上传(load_video_node) 与 时长/帧数预设(frame_number_node) 仅撤注册、文件保留，
#     因为 ripple_node / load_video_node 内部直接 import 它们的函数。
# ---------------------------------------------------------------------------
import importlib
from .load_video_node import register_load_video_routes
from .save_video_node import WN_SaveVideo
from .liquify_node import WN_LiquifyImage
from .sigma_curve_node import WN_SigmaCurve
from .web_cache import register_module_cache_headers

NODE_CLASS_MAPPINGS = {
    "XH_WN_SaveVideo": WN_SaveVideo,
    "XH_WN_LiquifyImage": WN_LiquifyImage,
    "XH_WN_SigmaCurve": WN_SigmaCurve,
}
NODE_DISPLAY_NAME_MAPPINGS = {
    "XH_WN_SaveVideo": "Save Video",
    "XH_WN_LiquifyImage": "Liquify Image",
    "XH_WN_SigmaCurve": "Sigma Curve",
}

# 无外部依赖的其余模块：同样逐个 try，单模块异常不拖垮整包
_CORE_PARTS = (
    ("ripple_node", "register_ripple_routes"),
    ("vae_degrid_node", None),
    ("long_ripple_node", None),  # XiaoHei 自研：H3 长镜头分块（依赖上面的 ripple_node）
)
for _mod, _route in _CORE_PARTS:
    try:
        _m = importlib.import_module("." + _mod, __name__)
        NODE_CLASS_MAPPINGS.update(getattr(_m, "NODE_CLASS_MAPPINGS", {}))
        NODE_DISPLAY_NAME_MAPPINGS.update(getattr(_m, "NODE_DISPLAY_NAME_MAPPINGS", {}))
        if _route:
            try:
                getattr(_m, _route)()
            except Exception as _e:
                print("[XiaoHei] 路由 %s 注册失败：%s" % (_route, _e))
    except Exception as _e:
        print("[XiaoHei] 模块 %s 加载失败：%s" % (_mod, _e))

for _reg in (register_load_video_routes, register_module_cache_headers):
    try:
        _reg()
    except Exception as _e:
        print("[XiaoHei] %s 注册失败：%s" % (_reg.__name__, _e))

# ComfyUI 只读顶层声明；子模块里这句与家族其它模块一致，属死变量（格式统一）。
WEB_DIRECTORY = "js"

#  2026-11-08 中文化：节点库里的显示名一并换成家族中文名
#   原包各 .py 的英文显示名一个字没改，只在聚合器最后统一覆盖（EN 态由前端语言表负责）。
_XH_WN_ZH_DISPLAY = {
    "XH_WN_SaveVideo": "保存视频",
    "XH_WN_LiquifyImage": "图像液化",
    "XH_WN_SigmaCurve": "Sigma 曲线",
    "XH_WN_RippleClip": "改帧·选片段",
    "XH_WN_RippleFromFrames": "改帧·从帧序列",
    "XH_WN_RippleApply": "改帧传播·条件合成",
    "XH_WN_RippleOutput": "改帧结果输出",
    "XH_WN_VAEDeGrid": "VAE 去网格",
    "XH_WN_H3AutoLongRipple": "改帧传播·长镜头分块"
}

NODE_DISPLAY_NAME_MAPPINGS.update(_XH_WN_ZH_DISPLAY)

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
