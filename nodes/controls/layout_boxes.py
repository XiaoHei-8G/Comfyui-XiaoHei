"""框选布局 XiaoHei - 在画布上画框，标出每个东西放哪，供 FLUX.3 / MOSS-Image / Ideogram 布局提示词使用。

1:1 复刻自 ComfyUI-Pixaroma 的 PixaromaLayoutBoxes（MIT 许可，原作者 Pixaroma），
2026-12-18 搬进 XiaoHei 家族：类名 XHLayoutBoxes、样式前缀/窗口全局/消息键全部
换家族命名，避免和原版插件并存时撞车；输出格式与官方 Create Bounding Boxes /
原版完全一致（elements 给布局提示词节点，preview 是带编号的预览图）。

节点发回两个输出：
  - elements  每个框的位置与里面的文字（与官方 Create Bounding Boxes 同形的
              [ymin, xmin, ymax, xmax] 0..1000 网格），供布局提示词节点读取
  - preview   框的编号预览图，有背景图时叠在背景上

所有决定都在 _layout_boxes_helpers.py（纯函数，无 torch / ComfyUI 依赖）。
前端驱动（同原版思路）：框存在 node.properties.layoutBoxes，浏览器端改完由
js/xh_layout_boxes/index.js 的 graphToPrompt 钩子填进隐藏输入 LayoutState，
所以框一变 ComfyUI 自己的缓存就会重跑，不需要 IS_CHANGED。
"""

import os
import uuid

import numpy as np
import torch

from ._layout_boxes_helpers import build_elements, parse_state, render_preview

_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_FONT = os.path.join(_ROOT, "assets", "fonts", "Inter-Variable.ttf")
_PICTURE_LONG = 1600      # 节点只需要显示背景


def _frame_rgb(image):
    """取 IMAGE 第一帧为 HxWx3 uint8。RGBA 丢掉 alpha，灰度复制成三通道。"""
    if image.dim() == 3:
        image = image.unsqueeze(0)
    frame = image[0]
    c = frame.shape[-1]
    if c > 3:
        frame = frame[..., :3]
    elif c < 3:
        frame = frame[..., :1].repeat(1, 1, 3)
    return (frame.detach().float().clamp(0, 1) * 255.0).round().to(torch.uint8).cpu().numpy()


def _save_picture(arr, unique_id):
    """把真正进来的背景图存成小图，给节点跑完以后显示用。写失败不能让整次运行失败。"""
    try:
        import folder_paths
        from PIL import Image

        pic = Image.fromarray(arr, "RGB")
        height, width = arr.shape[0], arr.shape[1]
        pic.thumbnail((_PICTURE_LONG, _PICTURE_LONG), Image.LANCZOS)
        folder = folder_paths.get_temp_directory()
        os.makedirs(folder, exist_ok=True)
        tag = "".join(ch if ch.isalnum() else "_" for ch in str(unique_id or "x"))[:40]
        name = f"xh_layout_{tag}_{uuid.uuid4().hex[:10]}.jpg"
        pic.save(os.path.join(folder, name), quality=92)
        return {"filename": name, "subfolder": "", "type": "temp",
                "width": int(width), "height": int(height)}
    except Exception as e:
        print(f"[XHLayoutBoxes] 节点预览背景图保存失败：{e}")
        return None


class XHLayoutBoxes:
    DESCRIPTION = (
        "框选布局 XiaoHei —— 在画布上画出画面里每个东西的位置（框选布局提示词 / 布局框）。"
        "在画布上拖动就画一个框，拖框可移动，拖角可改大小。每个框带编号，在框里写它放什么；"
        "需要写死具体文字的框（招牌、标题）可把类型切成「文字」。\n\n"
        "FLUX.3：在提示词里用 <obj_1>、<obj_2>… 引用对应框，再把 elements 接到 FLUX.3 Layout Prompt。"
        "MOSS-Image：不用写标签，把 elements 接到 MOSS-Image Layout Prompt，它会自动把框加进提示词。"
        "Ideogram 的 Build JSON Prompt 同样能读 elements。\n\n"
        "画布形状取自 width / height（接「分辨率 小黑」的宽高）或接进来的 background 背景图。"
        "框按画布比例保存，改尺寸位置不变。右上角展开按钮可打开大画面慢慢画。\n\n"
        "搜索关键词：layout、boxes、框选、布局、区域、构图、bounding box、flux 3、moss。"
    )

    CATEGORY = "XiaoHei/工具"
    FUNCTION = "run"
    # 跑完把结果显示在节点上：没改动时缓存命中也会重发结果（同原版 HAS_INTERMEDIATE_OUTPUT）。
    HAS_INTERMEDIATE_OUTPUT = True
    RETURN_TYPES = ("ARRAY", "IMAGE")
    RETURN_NAMES = ("elements", "preview")
    OUTPUT_TOOLTIPS = (
        "每个框作为一个提示词元素：框在哪、里面写了什么。接到 FLUX.3 Layout Prompt 或 MOSS-Image Layout Prompt（element），Ideogram 的 Build JSON Prompt 也能读。",
        "带编号的预览图；接了背景图时叠在背景上。方便和结果对比或提醒自己要画什么。",
    )

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "width": ("INT", {
                    "default": 1024, "min": 64, "max": 16384, "step": 8,
                    "tooltip": "将生成的画面宽度。和 height 一起决定画布形状。接「分辨率 小黑」的宽度，保证画布和潜空间一致；改尺寸时框的位置保持按比例不变。",
                }),
                "height": ("INT", {
                    "default": 1024, "min": 64, "max": 16384, "step": 8,
                    "tooltip": "将生成的画面高度。接「分辨率 小黑」的高度，保证画布形状和潜空间一致。",
                }),
            },
            "optional": {
                "background": ("IMAGE", {
                    "tooltip": "可选。把框画在这张图上，例如要修改的照片。画布形状改为跟图一致；接「加载图片」立刻显示，接其它节点要跑一次后显示。",
                }),
            },
            "hidden": {
                "LayoutState": "STRING",
                "unique_id": "UNIQUE_ID",
            },
        }

    def run(self, width, height, background=None, LayoutState=None, unique_id=None):
        boxes = parse_state(LayoutState)["boxes"]
        elements = build_elements(boxes)

        bg = None
        picture = None
        if isinstance(background, torch.Tensor) and background.dim() >= 3 and background.numel() > 0:
            bg = _frame_rgb(background)
            picture = _save_picture(bg, unique_id)

        rgb = render_preview(boxes, int(width), int(height), bg, _FONT)
        preview = torch.from_numpy(rgb.astype(np.float32) / 255.0).unsqueeze(0)

        entry = {"dims": [int(width), int(height)], "picture": picture}
        return {"ui": {"xh_layout_boxes": [entry]}, "result": (elements, preview)}


NODE_CLASS_MAPPINGS = {"XHLayoutBoxes": XHLayoutBoxes}
NODE_DISPLAY_NAME_MAPPINGS = {"XHLayoutBoxes": "框选布局 XiaoHei"}
