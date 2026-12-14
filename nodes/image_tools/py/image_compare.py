"""
 XiaoHei-图像对比拼图（XHImageCompare）  —— 2026-10-15 新增 · 2026-12-13 扩到 12 张 + 网格排版

── 为什么做这个节点 ────────────────────────────────────────
MINIMAX CHARACTER SWAP 工作流原来用第三方包 ComfyUI-RMBG 的 `AILab_ImageCompare`
把「参考图 vs 生成结果」拼成一张对比图，再送进 CreateVideo 成对比视频。
该包本机 import 失败，用户要求做 XiaoHei 自己的替代品。

── 做什么 ─────────────────────────────────────────────────
两种版式（layout 切换）：
  · horizontal 横排：最多 12 张**横向并排**，每张上方带一条标题栏（写文字标签）；
    各图按「基准图」的高度等比缩放 → 横向排列 → 高度对齐 → 拼成一张 IMAGE。
  · grid 网格：最多 12 张按「列数」落格，等分格子、图等比缩放居中、空位补背景色，
    沟槽固定 8px；每格左上角一个角标（有标题写标题，没写就写序号）。
  · 端口对齐 AILab_ImageCompare：text1/2/3 + size_base + text_color + bg_color，
    输入 image1/2/3（可选）；可零改线顶替。
  · 纯 PIL + torch，零新增依赖。

── 与 AILab_ImageCompare 的差别 ────────────────────────────
  · 颜色用 STRING 十六进制（AILab 用第三方 COLORCODE 类型，本节点不引入该依赖）
  · 多一个 `font_size`（标题字号）参数
  · 取每张图的**第 1 帧**参与拼接（批次图取首帧，符合"对比代表性画面"的习惯）

── 2026-12-13 扩展到 12 张的两个硬约束 ────────────────────
  ① **新参数一律追加在老参数之后**（text4/5/6 → layout → columns）。
     widgets_values 是按位置存的数组，插在中间会把老工作流的
     文字颜色 / 背景色 / 字号全部串位（家族踩过，§5 发版验收）。
  ② **页面数上限 12 不是拍脑袋**：4 列 × 1024 已经是 4096 宽，缩到 1920 屏
     每格 480px；再多就只剩轮廓。真要更多，该拆两轮跑。
"""

import math

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont

_CJK_FONTS = (
    "C:/Windows/Fonts/msyh.ttc",      # 微软雅黑
    "C:/Windows/Fonts/msyhbd.ttc",
    "C:/Windows/Fonts/simhei.ttf",    # 黑体
    "C:/Windows/Fonts/simsun.ttc",    # 宋体
    "C:/Windows/Fonts/arial.ttf",
)

_MAX_PANELS = 12          # 与前端 setupAutoGrowInputs 的 max 一字不差
_MAX_COLS = 12            # 列数上限（12 列 × 1024 = 12288，仍在浏览器安全区内）
_MAX_SIDE = 16384         # 单边像素安全区：超过就整体缩下来，别让浏览器解码崩
_GRID_GAP = 8             # 网格沟槽：固定 8px


def _load_font(size):
    """按字号加载字体：优先中文可用字体，全失败退回 PIL 内置位图字体。"""
    for path in _CJK_FONTS:
        try:
            return ImageFont.truetype(path, size)
        except Exception:
            continue
    try:
        return ImageFont.load_default(size)
    except Exception:
        return ImageFont.load_default()


def _parse_color(text, default=(0, 0, 0)):
    """把 "#RRGGBB" / "#RRGGBBAA" / "RRGGBB" 解析成 RGB 元组；解析失败用默认色。"""
    if not isinstance(text, str):
        return default
    s = text.strip().lstrip("#")
    if len(s) == 8:                      # 带 alpha，这里只取 RGB 部分
        s = s[:6]
    if len(s) != 6:
        return default
    try:
        return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))
    except ValueError:
        return default


def _tensor_to_pil(t):
    """ComfyUI IMAGE 单帧 (H,W,C) float 0~1 → PIL.Image（RGB）。"""
    arr = (t.detach().cpu().numpy() * 255.0).round().clip(0, 255).astype(np.uint8)
    if arr.ndim == 2:
        arr = np.stack([arr] * 3, axis=-1)
    if arr.shape[2] == 1:
        arr = np.repeat(arr, 3, axis=2)
    if arr.shape[2] == 4:
        arr = arr[:, :, :3]
    return Image.fromarray(arr, mode="RGB")


def _pil_to_tensor(img):
    """PIL.Image（RGB）→ ComfyUI IMAGE 单帧 (1,H,W,3) float 0~1。"""
    arr = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
    return torch.from_numpy(arr)[None, ...]


def _pick_base(panels, size_base):
    """选基准图：返回 (pil, 名字)。panels 每项 = [name, pil, txt]。"""
    if size_base == "smallest":
        return min(panels, key=lambda p: p[1].width * p[1].height)
    if isinstance(size_base, str) and size_base.startswith("image"):
        hit = next((p for p in panels if p[0] == size_base), None)
        return hit or max(panels, key=lambda p: p[1].width * p[1].height)
    return max(panels, key=lambda p: p[1].width * p[1].height)


def _fit_safe(img, color_bg):
    """单边超过 16384 就整体等比缩下来（浏览器 canvas / PNG 解码的安全区）。"""
    w, h = img.size
    m = max(w, h)
    if m <= _MAX_SIDE:
        return img
    k = _MAX_SIDE / float(m)
    return img.resize((max(1, int(round(w * k))), max(1, int(round(h * k)))), Image.LANCZOS)


class XHImageCompare:
    @classmethod
    def INPUT_TYPES(s):
        return {
            "required": {
                "text1": ("STRING", {"default": "图1", "multiline": False,
                                     "tooltip": "【 标题1】第 1 张图上方的文字；网格模式里当第 1 格的角标。\n"
                                                "English: caption drawn above panel 1 (also used as the tag in grid mode)"}),
                "text2": ("STRING", {"default": "图2", "multiline": False,
                                     "tooltip": "【 标题2】第 2 张图上方的文字。 | English: caption for panel 2"}),
                "text3": ("STRING", {"default": "图3", "multiline": False,
                                     "tooltip": "【 标题3】第 3 张图上方的文字。 | English: caption for panel 3"}),
                "size_base": (["largest", "smallest", "image1", "image2", "image3"], {
                    "default": "largest",
                    "tooltip": "【 基准图】以哪张图的高度为基准，其余图按比例对齐：\n"
                               "· largest=最大图  · smallest=最小图  · image1/2/3=指定某张\n"
                               "网格模式下它是「单格高度」的来源。\n"
                               "English: reference image for cell height (largest / smallest / image1-3)",
                }),
                "text_color": ("STRING", {"default": "#000000",
                                          "tooltip": "【 文字颜色】十六进制，如 #000000。\n"
                                                     "English: hex text color, e.g. #000000"}),
                "bg_color": ("STRING", {"default": "#FFFFFF",
                                        "tooltip": "【 背景色】标题栏 / 网格沟槽 / 空位 / 角标底色，十六进制。\n"
                                                   "English: hex background color (title bar, grid gap, empty cells, tags)"}),
                "font_size": ("INT", {"default": 28, "min": 8, "max": 200, "step": 1,
                                      "tooltip": "【 字号】标题文字大小；网格角标按它的 0.72 倍画。\n"
                                                 "English: caption font size (grid tag = 0.72x)"}),
                #  🔴 以下五项是 2026-12-13 新增，**必须排在老参数之后**（见文件头约束 ①）
                "text4": ("STRING", {"default": "图4", "multiline": False,
                                     "tooltip": "【 标题4】第 4 张图上方的文字（不接图就不显示这一行）。\n"
                                                "English: caption for panel 4"}),
                "text5": ("STRING", {"default": "图5", "multiline": False,
                                     "tooltip": "【 标题5】第 5 张图上方的文字。 | English: caption for panel 5"}),
                "text6": ("STRING", {"default": "图6", "multiline": False,
                                     "tooltip": "【 标题6】第 6 张图上方的文字。 | English: caption for panel 6"}),
                "compare_layout": (["horizontal", "grid"], {
                    "default": "horizontal",
                    "tooltip": "【 版式】horizontal=横排（逐格标题，最多 6 张最舒服）；\n"
                               "grid=网格（等分格子、8px 沟槽、图不拉伸、空位补底色，最多 12 张）。\n"
                               "English: horizontal strip vs. grid tiling",
                }),
                "grid_cols": ("INT", {"default": 3, "min": 1, "max": 12, "step": 1,
                                    "tooltip": "【 列数】只对网格模式有效：1~12，默认 3。行数按格数自动算。\n"
                                               "English: grid columns (1-12, default 3); rows auto"}),
            },
            "optional": {
                #  12 个口全声明：后端必须预先声明，前端加了口才真的能收到线
                #  （execution.py 只把 INPUT_TYPES 里声明过的键传给 run，没声明的一律丢弃）。
                "image1": ("IMAGE", {"tooltip": "【 图1】第 1 张（可空）。 | English: image 1 (optional)"}),
                "image2": ("IMAGE", {"tooltip": "【 图2】第 2 张（可空）。 | English: image 2 (optional)"}),
                "image3": ("IMAGE", {"tooltip": "【 图3】第 3 张（可空）。 | English: image 3 (optional)"}),
                "image4": ("IMAGE", {"tooltip": "【 图4】第 4 张（可空）。 | English: image 4 (optional)"}),
                "image5": ("IMAGE", {"tooltip": "【 图5】第 5 张（可空）。 | English: image 5 (optional)"}),
                "image6": ("IMAGE", {"tooltip": "【 图6】第 6 张（可空）。 | English: image 6 (optional)"}),
                "image7": ("IMAGE", {"tooltip": "【 图7】第 7 张（仅网格模式常用）。 | English: image 7 (optional)"}),
                "image8": ("IMAGE", {"tooltip": "【 图8】第 8 张（仅网格模式常用）。 | English: image 8 (optional)"}),
                "image9": ("IMAGE", {"tooltip": "【 图9】第 9 张（仅网格模式常用）。 | English: image 9 (optional)"}),
                "image10": ("IMAGE", {"tooltip": "【 图10】第 10 张（仅网格模式常用）。 | English: image 10 (optional)"}),
                "image11": ("IMAGE", {"tooltip": "【 图11】第 11 张（仅网格模式常用）。 | English: image 11 (optional)"}),
                "image12": ("IMAGE", {"tooltip": "【 图12】第 12 张（上限）。 | English: image 12 (optional)"}),
            },
        }

    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("IMAGE",)
    FUNCTION = "run"
    CATEGORY = "XiaoHei/Image"
    DESCRIPTION = (
        "【 图像对比拼图】最多 12 张图拼成一张：横排（逐格标题）或网格（等分格子 + 8px 沟槽）。\n"
        "常用于「原图 vs 生成结果」/ 多方案对比；输出一张 IMAGE，可接保存/成视频。"
    )

    #  text4/5/6 + layout + columns 用默认值接，老工作流里没有这些键也能跑
    def run(self, text1, text2, text3, size_base, text_color, bg_color, font_size,
            text4="", text5="", text6="", compare_layout="horizontal", grid_cols=3, **kwargs):
        color_text = _parse_color(text_color, (0, 0, 0))
        color_bg = _parse_color(bg_color, (255, 255, 255))

        #  收集实际接入的图（取每批的第 1 帧）
        #  标题数组统一成 12 格：text7~12 后端没有独立输入框（网格模式用序号角标就够了）
        titles = [text1, text2, text3, text4, text5, text6] + [""] * 6
        panels = []
        for i in range(1, _MAX_PANELS + 1):
            img = kwargs.get("image%d" % i)
            if img is None:
                continue
            panels.append(["image%d" % i, _tensor_to_pil(img[0]), titles[i - 1] or ""])

        if not panels:
            raise ValueError(
                "[XiaoHei-图像对比拼图] 至少接入一张图片（image1 ~ image12 任选）。")

        base = _pick_base(panels, size_base)[1]
        target_h = max(1, int(base.height))

        if str(compare_layout).strip().lower() == "grid":
            out = self._compose_grid(panels, base, grid_cols, color_bg, color_text, int(font_size))
        else:
            out = self._compose_row(panels, target_h, color_bg, color_text, int(font_size))

        return (_pil_to_tensor(_fit_safe(out, color_bg)),)

    # ── 横排：等比缩到同一高度 → 逐张上方贴标题栏 → 并排 ──────────────
    @staticmethod
    def _compose_row(panels, target_h, color_bg, color_text, font_size):
        #  标题栏高度：有字才留
        title_h = int(font_size * 1.8) if any(p[2].strip() for p in panels) else 0
        font = _load_font(font_size)

        canvases = []
        for _, pil, txt in panels:
            w = max(1, int(round(pil.width * target_h / pil.height)))
            im = pil.resize((w, target_h), Image.LANCZOS)

            canvas = Image.new("RGB", (w, title_h + target_h), color_bg)
            if title_h > 0 and txt:
                draw = ImageDraw.Draw(canvas)
                bbox = draw.textbbox((0, 0), txt, font=font)
                tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
                draw.text(((w - tw) / 2 - bbox[0], (title_h - th) / 2 - bbox[1]),
                          txt, font=font, fill=color_text)
            canvas.paste(im, (0, title_h))
            canvases.append(canvas)

        total_w = sum(c.width for c in canvases)
        total_h = max(c.height for c in canvases)
        out = Image.new("RGB", (total_w, total_h), color_bg)
        x = 0
        for c in canvases:
            out.paste(c, (x, 0))
            x += c.width
        return out

    # ── 网格：先定格 → 图等比缩放居中落格 → 空位补底色 → 左上角角标 ──────
    @staticmethod
    def _compose_grid(panels, base, columns, color_bg, color_text, font_size):
        n = len(panels)
        try:
            cols = int(columns)
        except (TypeError, ValueError):
            cols = 3
        #  列数夹在 1..12，且不超过图数（3 张图画 12 列 = 一排小图 + 9 个空格，没意义）
        cols = max(1, min(_MAX_COLS, cols, n))
        rows = int(math.ceil(n / float(cols)))

        #  🔴 单格尺寸 = **基准图**等比放到 target_h：格子比例跟基准图走，不是跟「最宽那张」走。
        #    踩过的坑：按所有图的最大宽算格子，混比例时最宽那张（16:9）把格子撑到 2276 宽，
        #    竖图（9:16）缩完只占 324 宽 ⇒ 一格 85% 是白底，整张拼图看起来像没排好。
        #    同比例输入（H3 出帧基本都是同分辨率）时两种算法完全等价，所以这里选更稳的。
        target_h = max(1, int(base.height))
        cell_h = max(1, target_h)
        cell_w = max(1, int(round(base.width * target_h / float(base.height))))
        gap = _GRID_GAP

        out_w = cols * cell_w + (cols - 1) * gap
        out_h = rows * cell_h + (rows - 1) * gap
        out = Image.new("RGB", (out_w, out_h), color_bg)
        draw = ImageDraw.Draw(out)

        #  角标字号跟**格子大小**走（不是跟 font_size 死走）：拼图动辄 5000px 宽，
        #  照 28px 画出来只有指甲盖大；但也不能无限放大，14~96 封口。
        tag_size = int(max(14, min(96, max(cell_h * 0.05, font_size))))
        font = _load_font(tag_size)
        pad = max(4, int(tag_size * 0.34))

        for idx, (_, pil, txt) in enumerate(panels):
            r, c = divmod(idx, cols)
            cx = c * (cell_w + gap)
            cy = r * (cell_h + gap)
            #  等比缩放进格子（高度或宽度任一触边就够）
            k = min(cell_w / float(pil.width), cell_h / float(pil.height))
            w = max(1, int(round(pil.width * k)))
            h = max(1, int(round(pil.height * k)))
            im = pil if (w, h) == pil.size else pil.resize((w, h), Image.LANCZOS)
            out.paste(im, (cx + (cell_w - w) // 2, cy + (cell_h - h) // 2))

            label = txt.strip() or str(idx + 1)
            bbox = draw.textbbox((0, 0), label, font=font)
            tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
            bx0, by0 = cx + gap, cy + gap
            bx1, by1 = bx0 + tw + pad * 2, by0 + th + pad * 2
            try:
                draw.rounded_rectangle((bx0, by0, bx1, by1),
                                       radius=max(2, pad), fill=color_bg)
            except Exception:
                draw.rectangle((bx0, by0, bx1, by1), fill=color_bg)
            draw.text((bx0 + pad - bbox[0], by0 + pad - bbox[1]),
                      label, font=font, fill=color_text)
        return out


NODE_CLASS_MAPPINGS = {"XHImageCompare": XHImageCompare}
NODE_DISPLAY_NAME_MAPPINGS = {"XHImageCompare": "图像对比拼图"}
