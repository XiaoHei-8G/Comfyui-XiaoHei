// XiaoHei · 工作流浏览器 中→英对照表（2026-12-17）
//   界面源码里的中文原文保持不动，英文模式由 trWB 统一翻译。
//   工作流文件名 / 文件夹名 / 模型名 / 用户备注是磁盘数据，一律不翻。

const COLORS = {
  "经典金": "Classic Gold", "暖橙": "Warm Orange", "砖红": "Brick Red", "玫粉": "Rose Pink",
  "紫罗兰": "Violet", "天蓝": "Sky Blue", "青绿": "Teal", "草绿": "Grass Green",
  "松绿": "Pine Green", "石板灰": "Slate Gray", "墨黑": "Ink Black", "浅灰": "Light Gray",
};
const SORTS = { "最近修改": "Recently modified", "名称": "Name", "节点数": "Node count" };
const COPY_KIND = { "模型": "model", " LoRA ": " LoRA ", "LoRA": "LoRA", "节点包": "node pack", "缺失节点": "missing node" };

export const WB_EN = {
  // ---- 窗口 / 工具栏 ----
  "工作流浏览器": "Workflow Browser",
  "重置窗口到默认大小/位置": "Reset window size & position",
  "搜索名字、模型、文件夹…": "Search names, models, folders…",
  "▦ 网格": "▦ Grid",
  "列表": "List",
  "小": "S", "中": "M", "大": "L",
  "点击切换排序方式": "Click to switch sort order",
  "在资源管理器中打开 workflows 目录": "Open the workflows folder in File Explorer",
  "打开文件夹": "Open Folder",
  "把画布上当前打开的工作流另存到某个文件夹": "Save the workflow open on the canvas into a folder",
  "存当前工作流": "Save Open Workflow",
  "选一个工作流": "Select a workflow",
  "看里面是什么": "to see what's inside",
  "输入": "Type",
  " 搜索": " to search",
  "搜索": "Search",
  " 打开": " to open",
  "打开": "Open",
  "双击": "Double-click",
  "选择": "Select",
  " 关闭": " to close",
  "关闭": "Close",
  "最近修改": "Recently modified",
  "名称": "Name",
  "节点数": "Node count",
  "刚刚": "just now",

  // ---- 侧栏 ----
  "全部工作流": "All Workflows",
  "收藏": "Favorites",
  "最近": "Recent",
  "文件夹": "Folders",
  "新建": "New",
  "(散落文件)": "(Loose files)",
  "在 workflows 根目录下新建文件夹": "Create a new folder in the workflows root",
  "更多：改名 / 删除文件夹": "More: rename / delete folder",
  "点一下给这个文件夹换个颜色 · 右键恢复自动": "Click to change this folder's color · right-click to reset auto",
  "收起": "Collapse",
  "展开": "Expand",
  "已恢复自动色块": "Reset to auto color",
  "选个颜色 · 点一下就换": "Pick a color · click to apply",
  "自定义…": "Custom…",
  "恢复自动": "Auto",
  "这里还没有工作流。": "No workflows here yet.",

  // ---- 详情 ----
  "目录": "Folder",
  "修改": "Modified",
  "节点": "Nodes",
  "大小": "Size",
  "解析失败": "Parse failed",
  "(根目录)": "(root)",
  "不在任何文件夹里": "Not in any folder",
  "你的备注": "Your Notes",
  "这个是干什么用的？可搜索。": "What is this for? Searchable.",
  "示例图": "Example Images",
  "＋ 添加图片": "＋ Add Images",
  "可多选；第一张会作为卡片和详情页的封面": "Multi-select allowed; the first image becomes the card & detail cover",
  "还没有自定义示例图。点「添加图片」上传，可一次选多张。": "No custom example images yet. Click “Add Images” to upload — multiple at once is fine.",
  "封面": "Cover",
  "设为封面": "Set as cover",
  "删除": "Delete",
  "加载这个工作流到画布": "Load this workflow onto the canvas",
  "取消收藏": "Unfavorite",
  "从收藏移除": "Remove from favorites",
  "加入收藏": "Add to favorites",
  "重命名": "Rename",
  "在这里直接改名字：回车确认，Esc 取消": "Rename inline: Enter to confirm, Esc to cancel",
  "复制一份": "Duplicate",
  "定位文件": "Reveal File",
  "删了找不回来，会先问一句": "Cannot be undone — you'll be asked first",
  "复制路径": "Copy Path",
  "已复制": "Copied",
  "复制失败": "Copy failed",
  "改成什么名字？（不用带 .json，回车确认，Esc 取消）": "New name? (.json optional; Enter to confirm, Esc to cancel)",
  "复制全部文件名": "Copy All Filenames",
  "用到的节点包": "Node packs used",
  "未知来源": "Unknown source",
  "ComfyUI 内置": "ComfyUI built-in",
  "前端 JS 节点": "Frontend JS nodes",
  "前端 JS 注册": "Frontend JS registered",
  "本地没装对应节点包，这个工作流现在跑不起来": "Required node packs are not installed — this workflow can't run yet",
  "当前 ComfyUI 里没有这个节点类型 —— 对应的节点包可能没装": "This node type is not available in ComfyUI — its node pack may not be installed",
  "这些是工作流里的组合节点（type 是 UUID），不是缺失的节点包": "These are subgraph nodes inside the workflow (UUID type), not missing node packs",

  // ---- 菜单 / 提示 ----
  "添加示例图": "Add Example Images",
  "删除文件": "Delete File",
  "改名": "Rename",
  "删除文件夹": "Delete Folder",
  "已删除": "Deleted",
  "当前没有打开的工作流": "No workflow is currently open",
  "读取原文件失败": "Failed to read the source file",
  "已在资源管理器中定位": "Revealed in File Explorer",
  "它已经在这个文件夹里了": "It's already in this folder",
  "文件夹名不能为空": "Folder name can't be empty",
  "文件夹名里不能带 / 或 \\": "Folder name can't contain / or \\",
  "打开失败：未取到工作流内容": "Open failed: could not read workflow content",
};

export const WB_RULES = [
  // ---- 排序 / 计数 ----
  [/^排序: (.+)$/, (s, m) => `Sort: ${SORTS[m[1]] || m[1]}`],
  [/^(\d+) 个工作流$/, (s, m) => `${m[1]} workflows`],
  [/^共 (\d+) 个工作流$/, (s, m) => `${m[1]} workflows total`],
  [/^当前显示 (\d+) 个，共 (\d+) 个$/, (s, m) => `Showing ${m[1]} of ${m[2]}`],

  // ---- 相对时间（老节点兜底）----
  [/^(\d+) 分钟前$/, (s, m) => `${m[1]} min ago`],
  [/^(\d+) 小时前$/, (s, m) => `${m[1]} hr ago`],
  [/^(\d+) 天前$/, (s, m) => `${m[1]} days ago`],
  [/^(.+) · (\d+) 节点$/, (s, m) => {
    const t = m[1].replace(/^刚刚$/, "just now")
      .replace(/(\d+) 分钟前/, "$1 min ago").replace(/(\d+) 小时前/, "$1 hr ago")
      .replace(/(\d+) 天前/, "$1 days ago");
    return `${t} · ${m[2]} nodes`;
  }],

  // ---- 位置 / 列表标题 ----
  [/^在 (.+)$/, (s, m) => `in ${m[1]}`],
  [/^用到的文件（(\d+)）$/, (s, m) => `Files used (${m[1]})`],
  [/^模型 (\d+)$/, (s, m) => `Models ${m[1]}`],
  [/^用到的节点包（(\d+)）$/, (s, m) => `Node packs used (${m[1]})`],
  [/^缺少的节点（(\d+)）$/, (s, m) => `Missing nodes (${m[1]})`],
  [/^子图节点 (\d+)$/, (s, m) => `Subgraph nodes ${m[1]}`],
  [/^已复制(.*)名称$/, (s, m) => `Copied ${COPY_KIND[m[1]] || (m[1].trim() || "")} name`],
  [/^复制完整名称：(.*)$/, (s, m) => `Copy full name: ${m[1]}`],
  [/^复制 (.+)$/, (s, m) => `Copy ${m[1]}`],

  // ---- 色板颜色名 ----
  [/^(经典金|暖橙|砖红|玫粉|紫罗兰|天蓝|青绿|草绿|松绿|石板灰|墨黑|浅灰) (#[0-9A-Fa-f]{6})$/, (s, m) => `${COLORS[m[1]] || m[1]} ${m[2]}`],
  [/^色块已自定义 (#[0-9A-Fa-f]{6})\n点一下换色 · 右键恢复自动$/, (s, m) => `Custom color ${m[1]}\nClick to change · right-click to reset auto`],
  [/^色块已换成 (.+)$/, (s, m) => `Color set to ${m[1]}`],

  // ---- 节点包 title 多行信息 ----
  [/\n分类：|\n节点：/, (s) => s
    .replace(/\n分类：/g, "\nCategory: ").replace(/\n节点：/g, "\nNodes: ")
    .replace(/前端 JS 注册/g, "Frontend JS registered")],

  // ---- 打开失败 / 保存 / 改名 / 复制 ----
  [/^加载失败：(.*)（确认 ComfyUI 已重启且后端路由已加载）$/, (s, m) => `Load failed: ${m[1]} (make sure ComfyUI was restarted and backend routes are loaded)`],
  [/^已经有一个叫「(.+)」的工作流了$/, (s, m) => `A workflow named “${m[1]}” already exists`],
  [/^已经有一个叫「(.+)」的了$/, (s, m) => `A workflow named “${m[1]}” already exists`],
  [/^文件夹已建：(.*)$/, (s, m) => `Folder created: ${m[1]}`],
  [/^建文件夹失败：(.*)$/, (s, m) => `Create folder failed: ${m[1]}`],
  [/^文件夹已改名为：(.*)$/, (s, m) => `Folder renamed to: ${m[1]}`],
  [/^文件夹重命名失败：(.*)$/, (s, m) => `Rename folder failed: ${m[1]}`],
  [/^文件夹已删除：(.*)$/, (s, m) => `Folder deleted: ${m[1]}`],
  [/^删除文件夹失败：(.*)$/, (s, m) => `Delete folder failed: ${m[1]}`],
  [/^已移到：(.+)$/, (s, m) => `Moved to: ${m[1] === "根目录" ? "root" : m[1] === "全部工作流" ? "All Workflows" : m[1]}`],
  [/^移动失败：(.*)$/, (s, m) => `Move failed: ${m[1]}`],
  [/^已改名为：(.*)$/, (s, m) => `Renamed to: ${m[1]}`],
  [/^重命名失败：(.*)$/, (s, m) => `Rename failed: ${m[1]}`],
  [/^已复制为：(.*)$/, (s, m) => `Duplicated as: ${m[1]}`],
  [/^复制失败：(.*)$/, (s, m) => `Copy failed: ${m[1]}`],
  [/^定位失败：(.*)$/, (s, m) => `Reveal failed: ${m[1]}`],
  [/^已存到：(.*)$/, (s, m) => `Saved to: ${m[1]}`],
  [/^保存失败：(.*)$/, (s, m) => `Save failed: ${m[1]}`],
  [/^删除失败：(.*)$/, (s, m) => `Delete failed: ${m[1]}`],
  [/^打开失败：(.*)$/, (s, m) => `Open failed: ${m[1]}`],
];
