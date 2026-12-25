"""XiaoHei-提示词预设 / XiaoHei-主体与背景 —— 1:1 复刻 Pixaroma Prompt Presets（MIT）。

只改接线标识：class_type 前置 XH、隐藏输入前置 XH、路由 /xh/prompt_presets/*、
用户库 user/xiaohei/prompt_presets.json；逻辑、画廊、配图、混搭与 Run 三态逐行照抄。
"""
from .node_prompt_presets import (
    NODE_CLASS_MAPPINGS as _M_PRESETS,
    NODE_DISPLAY_NAME_MAPPINGS as _D_PRESETS,
)
from .node_subject_background import (
    NODE_CLASS_MAPPINGS as _M_SBG,
    NODE_DISPLAY_NAME_MAPPINGS as _D_SBG,
)

NODE_CLASS_MAPPINGS = {**_M_PRESETS, **_M_SBG}
NODE_DISPLAY_NAME_MAPPINGS = {**_D_PRESETS, **_D_SBG}

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "register_routes"]


def register_routes():
    from .routes import register_routes as _reg
    _reg()
