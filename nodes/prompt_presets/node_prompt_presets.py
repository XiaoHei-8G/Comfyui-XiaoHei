"""Prompt Presets XiaoHei - ready-made prompts you PICK: art styles, photo looks and edit prompts.

The browser decides what runs (one preset, a random one, or every visible preset
of a category) and injects each item's template and box values as the hidden
PromptPresetsState. Python builds the final text, because only Python sees a
WIRED subject. Deliberately NO IS_CHANGED: the state travels in the prompt, so
ComfyUI caches correctly, and a NaN would re-run everything downstream
(free-vram.md). Outputs are lists (OUTPUT_IS_LIST), Prompt Each's way: "Run them
all" makes one picture per preset in ONE queue entry (prompt-each.md).
"""
from ._prompt_presets_helpers import build_prompt, parse_state


class XHPromptPresets:
    DESCRIPTION = (
        "提示词预设 XiaoHei —— 现成风格提示词直接挑，不用自己写：19 个分类、1239 条艺术风格、照片质感与编辑提示词，"
        "每条都带效果小图。\n\n"
        "选「分类」再选「预设」（也可用左右箭头切换，或点「浏览图库」搜索），选文生图或编辑，填「主体」和可选的「背景」，"
        "节点即输出成品提示词。只生成文字，任何模型都能接。\n\n"
        "「混搭第二种风格」把两种风格放进一张图：第一种负责画，第二种给颜色和氛围；该行骰子每次运行随机抽第二风格。\n\n"
        "运行档：「仅当前」跑显示的预设；「随机」每次从所选列表（某分类或全部预设）抽一条并留在节点上；"
        "「全部」一次运行把该分类每条预设各出一张图，把 name 输出接进 Image Grid 的名称口可得带标签拼图。\n\n"
        "自建预设、对内置预设的修改、收藏与隐藏统一保存在 ComfyUI 用户目录的一个文件里，更新不会覆盖。"
    )

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {},
            "optional": {
                "subject": ("STRING", {
                    "forceInput": True,
                    "tooltip": (
                        "可选。接别的节点的文字作为主体，代替节点上的输入框。要混搭两种风格请用节点上的「混搭第二种风格」。"
                        "若两个本节点串接且都开「全部」，会跑笛卡尔积（40×40=1600 张），名称只来自本节点的预设。"
                    ),
                }),
                "background": ("STRING", {
                    "forceInput": True,
                    "tooltip": (
                        "可选。接别的节点的文字作为背景，代替节点上的输入框：纯色底或场景地点。"
                        "「主体与背景 XiaoHei」可同时给多个本节点喂同样的两段文字。仅文生图模式使用。"
                    ),
                }),
            },
            "hidden": {"XHPromptPresetsState": ("STRING", {"default": "{}"})},
        }

    RETURN_TYPES = ("STRING", "STRING")
    RETURN_NAMES = ("prompt", "name")
    OUTPUT_IS_LIST = (True, True)
    OUTPUT_TOOLTIPS = (
        "成品提示词。接到 CLIP Text Encode 或任意文本输入；运行档为「全部」时每条预设一段，后续流程逐条运行。",
        "预设名称（双风格为「第一种 + 第二种」），可接 Image Grid 标签或 Save Image 文件名。",
    )
    FUNCTION = "build"
    CATEGORY = "XiaoHei/提示词/风格预设"

    def build(self, subject=None, background=None, XHPromptPresetsState="{}"):
        items = parse_state(XHPromptPresetsState)
        if not items:
            # An empty output list skips the whole downstream graph without a word (prompt-each.md #2).
            raise ValueError(
                "提示词预设 XiaoHei：没有可运行的预设。请在节点上选一条（所选模式下没有文字的预设会被跳过）。"
                " "
            )
        wired = subject if isinstance(subject, str) else None
        wired_bg = background if isinstance(background, str) else None
        prompts, names = [], []
        for it in items:
            values = dict(it["values"])
            if wired is not None:
                values["subject"] = wired
            # The example background stands down when the user's own subject names a place. A wired background is
            # the user's own choice, so it never does.
            auto = wired_bg is None and it["bgEx"] and (wired is not None or not it["subjEx"])
            if wired_bg is not None:
                values["background"] = wired_bg
            text = build_prompt(it["template"], values, it["bg"], auto, it["ground"])
            if text:
                prompts.append(text)
                names.append(it["name"])
        if not prompts:
            raise ValueError("提示词预设 XiaoHei：生成的提示词全为空，请填写节点上的输入框。")
        return (prompts, names)


NODE_CLASS_MAPPINGS = {"XHPromptPresets": XHPromptPresets}
NODE_DISPLAY_NAME_MAPPINGS = {"XHPromptPresets": "提示词预设 XiaoHei"}
