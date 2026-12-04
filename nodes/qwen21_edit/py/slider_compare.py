# ---------------------------------------------------------------------------
# 2026-12-04：支持 batch 多帧对比 —— 原来只取 image_a[0]/image_b[0]，
#   一批出 4 张只能看第 1 张，剩下要重跑。现在整批编码成列表发前端，
#   节点底部加翻页箭头切换；上限 16 帧防止 base64 撑爆工作流存档。
# ---------------------------------------------------------------------------
# 1:1 port from ComfyUI-BlueBox (MIT License)
#   Copyright (c) 2026 zhoutingxi
#   https://github.com/zhoutingxi/ComfyUI-BlueBox
#   Algorithm preserved verbatim; only identifiers, metadata, tooltips and
#   scipy.ndimage.distance_transform_edt -> cv2.distanceTransform changed.
#   The above copyright notice is retained per the MIT license.
# ---------------------------------------------------------------------------
import io
import base64
import torchvision.transforms as T
from PIL import Image


to_pil_image = T.ToPILImage()

# 单侧最多对比帧数（两侧各 16 ⇒ 32 张 base64，工作流存档仍可控）
_MAX_FRAMES = 16


def _encode_image(tensor, fmt, quality):
    """ComfyUI IMAGE 张量 (H,W,C) float [0,1] -> (base64_str, mime, w, h)"""
    pil_image = to_pil_image(tensor.permute(2, 0, 1).clamp(0, 1))
    width, height = pil_image.size

    with io.BytesIO() as buffered:
        if fmt == "WEBP":
            pil_image.save(buffered, format="WEBP", quality=quality)
            mime = "image/webp"
        else:
            pil_image.save(buffered, format="PNG")
            mime = "image/png"
        data = base64.b64encode(buffered.getvalue()).decode("utf-8")

    return data, mime, width, height


class XHImageSliderCompare:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image_a": ("IMAGE", {"tooltip": "【 A 图】分割线左侧（或底层）的图。 | English: Image A (left / bottom layer)."}),
                "image_b": ("IMAGE", {"tooltip": "【 B 图】分割线右侧（或上层）的图。 | English: Image B (right / top layer)."}),
                "format": (["WEBP", "PNG"], {
                    "default": "WEBP",
                    "tooltip": "【 预览格式】WEBP 体积小，PNG 无损但慢。只影响预览，不落盘。 | English: Inline preview encoding, preview only."}),
                "quality": ("INT", {
                    "default": 85, "min": 1, "max": 100, "step": 1,
                    "tooltip": "【 WEBP 质量】仅 WEBP 生效；PNG 模式忽略。 | English: WEBP quality; ignored for PNG."}),
            },
        }

    DESCRIPTION = (
        "【XiaoHei-双图滑块对比】两张图叠在同一位置，拖动分割线查看改图前后差异，"
        "base64 内联预览、不写盘；右键可保存 / 复制单张图。"
    )
    RETURN_TYPES = ()
    FUNCTION = "compare"
    CATEGORY = "XiaoHei/Image"
    OUTPUT_NODE = True
    DESCRIPTION = (
        "Slider comparison of two images via base64 preview, no disk save. "
        "Drag the divider to reveal A (first input) / B (second input)."
    )

    def compare(self, image_a, image_b, format, quality):
        # 整批编码：前端可在底部翻页逐帧对比（原来只看第 0 张）
        a_enc = [_encode_image(im, format, quality) for im in image_a[:_MAX_FRAMES]]
        b_enc = [_encode_image(im, format, quality) for im in image_b[:_MAX_FRAMES]]

        return {
            "ui": {
                "image_a": [e[0] for e in a_enc],
                "image_a_mime": [e[1] for e in a_enc],
                "image_b": [e[0] for e in b_enc],
                "image_b_mime": [e[1] for e in b_enc],
                "size_a": [[e[2], e[3]] for e in a_enc],
                "size_b": [[e[2], e[3]] for e in b_enc],
                "truncated": len(image_a) > _MAX_FRAMES or len(image_b) > _MAX_FRAMES,
            },
            "result": ()
        }


NODE_CLASS_MAPPINGS = {
    "XHImageSliderCompare": XHImageSliderCompare,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "XHImageSliderCompare": "双图滑块对比",
}