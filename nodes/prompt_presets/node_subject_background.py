"""Subject and Background XiaoHei - two text boxes, two outputs.

The companion of Prompt Presets XiaoHei: write the subject and the background
once and wire both into as many Prompt Presets nodes as you like, so the same
picture comes out in several styles. The texts live on the node (properties) and
the browser injects them as the hidden SubjectBackgroundState, so the text is
exactly what the boxes show. No IS_CHANGED: the state travels in the prompt.
"""
import json


def _texts(raw):
    """(subject, background) from the injected JSON; anything unreadable is empty text."""
    try:
        data = json.loads(raw) if isinstance(raw, str) else raw
    except Exception:
        data = None
    if not isinstance(data, dict):
        data = {}
    return tuple(data.get(k) if isinstance(data.get(k), str) else "" for k in ("subject", "background"))


class XHSubjectBackground:
    DESCRIPTION = (
        "主体与背景 XiaoHei —— 两个文本框、各带一个输出，专为「提示词预设 XiaoHei」配套。\n\n"
        "在「主体」里写画面内容，在「背景」里写地点或纯色，再把两个输出分别连到两个或更多提示词预设节点："
        "每种风格共用同一段主体与背景，改一处即可全部同步。\n\n"
        "背景可选：留空时由各风格自动选择纯色底或贴合氛围的场景；主体已写地点时也不额外加背景。"
    )

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {},
            "hidden": {"XHSubjectBackgroundState": ("STRING", {"default": "{}"})},
        }

    RETURN_TYPES = ("STRING", "STRING")
    RETURN_NAMES = ("subject", "background")
    OUTPUT_TOOLTIPS = (
        "主体文字。接进「提示词预设 XiaoHei」的 subject 输入，或任意文本输入。",
        "背景文字。接进「提示词预设 XiaoHei」的 background 输入，或任意文本输入。",
    )
    FUNCTION = "texts"
    CATEGORY = "XiaoHei/提示词/风格预设"

    def texts(self, XHSubjectBackgroundState="{}"):
        return _texts(XHSubjectBackgroundState)


NODE_CLASS_MAPPINGS = {"XHSubjectBackground": XHSubjectBackground}
NODE_DISPLAY_NAME_MAPPINGS = {"XHSubjectBackground": "主体与背景 XiaoHei"}
