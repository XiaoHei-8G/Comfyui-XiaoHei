"""多路开关（XiaoHei）— 把接进来的 N 路输入里「当前激活」的那一路原样送出去。

1:1 复刻自 ComfyUI-Pixaroma 的 nodes/node_switch.py（MIT，Copyright (c) 2026 pixaroma）：
懒加载判断、越界回落、报错文案结构全部照抄，只改接线标识：
  class_type:  PixaromaSwitch → XHSwitch
  隐藏输入:     SwitchState    → XHSwitchState
  前端状态键:   switchState    → xhSwitchState
  显示名 / CATEGORY / 报错前缀家族规范化。

为什么必须有后端（而不只是前端）：
  每一路 input_N 都声明 "lazy": True，check_lazy_status() 只向 ComfyUI 要
  「激活那一行」的上游分支 ⇒ 没被选中的分支**完全不执行**。纯前端做不到这件事：
  API 直连（没有浏览器）时只有后端这一层能决定跑哪条分支。

JS 前端（js/xh_switch/）负责：画行、行开关、点标签改名、自动增行 / 收行，
并把激活行号写进隐藏输入 XHSwitchState（app.graphToPrompt 钩子注入）。
"""

MAX_INPUTS = 32


def _active_index(switch_state):
    """从隐藏的 XHSwitchState 读出 1 起始的激活行号；越界 / 垃圾值一律回落到 1。

    走 float() 是为了容忍手改过的 API 导出：'2'、2、2.0、'2.0' 都算第 2 行。
    （API 导出本来就是给人手改的；int('2.0') 会直接抛错，结果会悄悄变成第 1 行。）
    """
    try:
        idx = int(float(str(switch_state).strip()))
    except (TypeError, ValueError):
        return 1
    if idx < 1 or idx > MAX_INPUTS:
        return 1
    return idx


class XHSwitch:
    DESCRIPTION = (
        "【干什么】多路开关 —— 把接进来的任意一路原样送到输出口。最多 32 路，"
        "接哪种线都行（模型、CLIP、图像、文字、音频……）。\n"
        "【怎么用】把各路接进节点左边的输入口，点某一行（或那一行右边的小开关）"
        "把它设为「当前激活」，这一路的值就流到输出。\n"
        "【自动长行】接一根线自动多出一行空位；拔掉一根线对应那一行收起。"
        "每路可以双击改名（或直接改行里的名字框），名字跟着工作流保存。\n"
        "【只跑激活的那一路】没被选中的分支不会被执行，也不会拖慢出图、"
        "不会因为没下载的模型而报错。\n"
        "【注意】当前激活的那一路必须接着线，空着会提示「激活的那一行没有接线」。"
    )

    @classmethod
    def INPUT_TYPES(cls):
        # "lazy": True ⇒ ComfyUI 不会提前计算上游分支，等 check_lazy_status()
        # 点名要哪一路才算哪一路。这是「只跑激活行」的唯一机制（API 直连也靠它）。
        optional = {
            f"input_{i}": (
                "*",
                {
                    "forceInput": True,
                    "lazy": True,
                    "tooltip": "【输入】接到这里的线可被选中透传。在节点上点这一行把它设为激活，这一路的值就原样输出。 | English: An input to route. Click a row's toggle to make it active.",
                },
            )
            for i in range(1, MAX_INPUTS + 1)
        }
        return {
            "required": {},
            "optional": optional,
            # 前端在提交时注入激活行号（app.graphToPrompt 钩子，家族一键分辨率同款）。
            "hidden": {
                "XHSwitchState": ("STRING", {"default": "1"}),
            },
        }

    RETURN_TYPES = ("*",)
    RETURN_NAMES = ("output",)
    OUTPUT_TOOLTIPS = ("激活那一行接进来的值，原样透传。",)
    FUNCTION = "pick"
    CATEGORY = "XiaoHei/逻辑与数值/数值逻辑"
    SEARCH_ALIASES = ["switch", "多路开关", "切换开关", "路由", "route", "多选一"]

    def check_lazy_status(self, XHSwitchState="1", **kwargs):
        """只向 ComfyUI 要「激活行」的上游分支。

        接了线但还没算的输入，是 key 在、值为 None；没接线的输入 key 根本不在。
        所以 `key in kwargs` 正好区分「接了，请去算」和「没接」。
        没接时返回 [] 是故意的：节点照常执行、由 pick() 抛出清楚的中文提示，
        而不是让 ComfyUI 抛一条原始的 NodeInputError。必须返回 list（返回别的会被忽略）。
        """
        key = f"input_{_active_index(XHSwitchState)}"
        if key in kwargs and kwargs[key] is None:
            return [key]
        return []

    def pick(self, XHSwitchState="1", **kwargs):
        key = f"input_{_active_index(XHSwitchState)}"
        val = kwargs.get(key)
        if val is None:
            raise ValueError(
                "多路开关 XiaoHei：当前激活的那一行没有接线。"
                "请至少给某一行接一根线，再点这一行把它设为激活。"
            )
        return (val,)


NODE_CLASS_MAPPINGS = {"XHSwitch": XHSwitch}
NODE_DISPLAY_NAME_MAPPINGS = {"XHSwitch": "多路开关 XiaoHei"}
