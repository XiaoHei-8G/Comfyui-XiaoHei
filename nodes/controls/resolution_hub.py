"""分辨率 小黑（XiaoHei）— 三个选尺寸节点合一后的统一出口。

2026-12-17 融合：把原先几个互相重叠的「选尺寸 / 算尺寸」节点收进同一个节点
（页签），菜单里只留 1 个总管 + 原来的「尺寸建议」：

    常用档      ← XH_ResolutionQuick（3x3 比例格 + 8 个常用精确档）
    比例×像素   ← XHResolutionSelect（宽高比 × 百万像素 × 倍数对齐）
                   + XH_ResolutionQuick 的自定义宽高（可输入 1024+128 算式）
    我的收藏    ← XH_Sizes（自己的尺寸收藏：增删、排序、星标、竖横翻转、对齐）

「拖拽」页签（原 XH_WN_DragResolution）因实际使用率低已移除（2026-12-17）；
旧存档停在拖拽页签时前端会自动落到「比例×像素 · 手填宽高」并沿用原尺寸。

旧节点已随融合删除，不再注册、不再随包分发；旧工作流里若还有旧节点，
需删掉并换成「分辨率 小黑」重选尺寸。

所有界面都在 JS 侧（js/xh_resolution_hub/）；Python 唯一的输入是隐藏的
序列化状态字符串，运行时由 app.graphToPrompt 注入（与一键分辨率 / 尺寸清单同款）。
JS 已经算好当前激活页签的最终宽高并存进 state.w / state.h，Python 只读回并做
范围兜底（64 ~ 16384）。
"""

import json

DEFAULT_STATE = {
    "tab": "ratio",
    "w": 1024,
    "h": 1024,
}


def _clamp(n: int, lo: int, hi: int) -> int:
    return max(lo, min(hi, int(n)))


class XH_ResolutionHub:
    DESCRIPTION = (
        "分辨率 小黑 - 把常用档、比例×像素、我的收藏三种选尺寸方式合到一个节点的 3 个页签里，"
        "输出统一的 width / height 两个 INT。\n\n"
        "· 常用档：点比例（1:1、16:9、9:16、2:1、3:2、2:3、4:3、3:4、4:5），再点该比例下的常用精确尺寸；"
        "每行右侧标出「对齐档」——宽高都能被 8 / 16 / 32 / 64 整除，最高只显示 64 倍数（如 2048×2048 显示 64 倍数、1280×720 显示 16 倍数）。\n"
        "· 比例×像素：按「宽高比 × 百万像素」计算，换比例时总像素固定；另有「手填宽高」页内切换，"
        "可直接输入算式（1024+128、512*2），按对齐倍数取整。\n"
        "· 我的收藏：自己维护常用尺寸列表（齿轮里增删、拖动排序、标星推荐、竖屏/横屏翻转、对齐倍数），最多 40 条。\n\n"
        "当前激活的是哪个页签，节点就输出那个页签的宽高；切换页签会立刻改变输出。"
        "状态跟随工作流保存与恢复。旧的分辨率选择器 / 一键分辨率 / 尺寸清单已并入本节点"
        "并从节点库删除（原拖拽页签使用率低已取消），旧工作流里的旧节点请删掉，换成「分辨率 小黑」在对应页签重选即可。"
    )

    @classmethod
    def INPUT_TYPES(cls):
        # XHResolutionHubState 是 hidden（无 widget、无输入圆点）。JS 前端把状态存在
        # node.properties.xhResolutionHubState，运行时经 app.graphToPrompt 注入隐藏输入。
        return {
            "required": {},
            "hidden": {
                "XHResolutionHubState": ("STRING", {"default": json.dumps(DEFAULT_STATE)}),
            },
        }

    RETURN_TYPES = ("INT", "INT")
    RETURN_NAMES = ("width", "height")
    OUTPUT_TOOLTIPS = (
        "当前页签选中的宽度（像素）。",
        "当前页签选中的高度（像素）。",
    )
    FUNCTION = "get_resolution"
    CATEGORY = "XiaoHei/Image"

    def get_resolution(self, XHResolutionHubState: str):
        try:
            state = json.loads(XHResolutionHubState)
            if not isinstance(state, dict):
                state = {}
            w = int(state.get("w", 1024))
            h = int(state.get("h", 1024))
        except Exception:
            print("[XiaoHei] 分辨率 小黑：状态解析失败，回退到 1024x1024")
            w, h = 1024, 1024
        w = _clamp(w, 64, 16384)
        h = _clamp(h, 64, 16384)
        return (w, h)


NODE_CLASS_MAPPINGS = {"XH_ResolutionHub": XH_ResolutionHub}
NODE_DISPLAY_NAME_MAPPINGS = {"XH_ResolutionHub": "分辨率 小黑"}
