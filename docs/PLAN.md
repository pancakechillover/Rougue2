# ScholarDungeon 3.0 改造计划（v3 · 定稿版）

> **当前状态（2026-12-16 · `v1.1.3`）**：本计划中的 **Phase 1 – Phase 4 核心功能底座与首轮 UI 打磨已落地实现**（`v1.1.0`–`v1.1.3`）。当前进入逐项 UI/视觉精修阶段，后续交接给 Google AI Studio 的待办清单见 [PLAN-3.0-HANDOFF.md](./PLAN-3.0-HANDOFF.md)。
>
> （原 2026-09 旧版《统一账户与双核云端架构重构计划》已完成历史使命并移除，需要追溯可查 git 历史。）
>
> **核心架构边界**：
> - **顶部全局栏（Header Timer Bar）**：替换原顶部左侧 Focus 展示位，常驻 Toggl 式快速打点/正计时条（`正在做什么 + Tag/分类 + 可选 Expedition`），全站随时可用。
> - **`Explore`（Timer 页）**：专管详细计时（正计时/倒计时双模、暂停计条、分心、循环、PiP、Favorites、Idle 防忘停）。
> - **`Ledger`（独立一级页，侧边栏 + 移动端 6 格底边栏）**：纯粹的时间账本与面向自己的复盘可视化（链式时间点表、速记粘贴、旧账本 `.xlsx` 直导、24h 条带矩阵、7 大类与 Tag 下钻分析）。
> - **`Start / End of the Day`**：直接复用现有早晚页面，承接起床首锚点与晚间补分类/产出汇总/入睡打卡。

---

## 一、三大界面职责划分（彻底解耦，零重复）

```mermaid
flowchart TB
  H["全局顶部栏 HeaderTimerBar（替换原左侧 Active Dungeon 位）\n输入「正在做什么」 + 选 Tag/分类 + 可选绑定 Expedition + 正/倒计时控制"]
  E["Explore / Timer 页（详细计时台）\nStopwatch 正计时 · Countdown 番茄 · 暂停自动记条\nFavorites 快捷 · Idle 防忘停 · 分心 · PiP / 全屏"]
  L["Ledger 页（独立一级页 · 侧边栏 & 移动端 6 格底边栏）\n纯粹账本：单时间点链式表 · 混合段拆分 · 速记粘贴 · Excel 直导\n面向自己展示：多日 24h 条带 · 清醒占比 + Tag 下钻 · 产出墙"]
  SE["现有 Start of the Day / End of the Day\n早起落首锚点闭合昨晚睡眠 · 晚间补空白分类/产出/入睡打卡"]

  H <--> E
  H --> L
  E --> L
  SE <--> L
```

---

## 二、已锁定的 5 项核心规则

### 1. 自由可编辑分类体系 + 与 Tag 双向联动

- **所有分类与 Tag 均可随时自由增删、重命名、调色、调序、拖拽归属**（纯英文 UI 默认名，支持自由输入中英文，并在 Excel/速记导入时自动识别中英文别名）。
- **初始 7 大类 & 联动 Tag 预设**：

| 序号 | 大类（英文默认 / 中文含义） | 初始联动 Tag（英文默认 / 中文含义） | 统计属性 |
| :---: | :--- | :--- | :--- |
| 1 | `Work`（工作） | `Thesis`（论文）、`Coursework`（课业） | 计入清醒 · 产出类 |
| 2 | `Study`（学习） | `Reading`（阅读）、`Coding`（代码） | 计入清醒 · 产出类 |
| 3 | `Life`（生活） | `Meal`（吃饭）、`Commute`（通勤）、`Workout`（运动） | 计入清醒 |
| 4 | `Leisure`（娱乐） | `Gaming`（游戏） | 计入清醒 |
| 5 | `Social`（社交） | `Chat`（聊天） | 计入清醒 |
| 6 | `Sleep`（睡眠） | *（可自由增补，如 Nap）* | 睡眠类（不计入清醒分母） |
| 7 | `Drift`（无意识度过） | *（可自由增补，如 Scrolling / Insomnia）* | 计入清醒 |

- **双向联动**：
  1. **选 Tag → 自动带出所属大类**（例如选 `Thesis` 自动归 `Work`，选 `Meal` 自动归 `Life`）；
  2. **选大类 → 优先展示该大类下的子 Tag**（白天赶时间也可只选大类或留空，晚上在 `End of the Day` 一键补齐）；
  3. **绑定 Expedition → 自动继承该 Expedition 的 Tag 与对应大类**；
  4. **看板点击大类 → 下钻展开该大类内部各 Tag 时长占比**。

---

### 2. 秒表双模（正计时 + 倒计时）与「暂停计入独立条目」

- **模式**：支持 `Stopwatch`（正计时，从 `00:00` 向上计时）与 `Countdown`（现有番茄倒计时）随时切换。
- **全场景记录 & 严格金币边界**：
  - **未激活 Expedition（杂事）**：记录任意日常活动，停止/切换时直接写入 `Ledger`，**0 金币、0 XP、0 宝箱弹窗、不干扰专注 Streak**。
  - **激活了 Expedition（专注）**：正计时或倒计时产生的**实际专注分钟数**按 `1 focus min = 1 coin` 发放金币 + XP + 推进 Dungeon 进度，并同步写入 `Ledger`。
- **暂停中断自动记为一条（零空洞机制）**：
  - 例：`14:00` 开始专注 `Thesis`，`14:35` 按下 **Pause**：
    1. `14:00 – 14:35 (35m)` 正常闭合入账（若绑定 Expedition，锁定这 35 分钟有效专注）；
    2. 同时自 `14:35` 起自动开启一条 **暂停条目**（默认事件名 `Paused`，可在顶部栏或 Timer 页随时改名如「上厕所/接电话」，默认不发金币）；
  - `14:43` 按下 **Resume**：
    1. 闭合 `14:35 – 14:43 (8m)` 暂停条目入账；
    2. 自 `14:43` 起继续开启新的 `Thesis` 专注段。
  - 防误触保护：短于 `1 分钟` 的瞬间暂停/恢复自动忽略，不污染账本。
- **Toggl 辅助交互（放在 `Explore` Timer 页与顶部栏）**：
  - `Ledger` 历史行点击 `▶` 一键唤醒全局计时器续计同类事件；
  - `Explore` 内置 `Favorites` 常用快捷条与 `Idle Detection`（离开超阈值提示保留 / 从离开点拆分 / 丢弃）。

---

### 3. 全局顶部常驻计时条（`HeaderTimerBar`）

替换 `src/App.tsx` 顶栏左侧原本仅展示 `currentDungeon`（或 `Go Dungeons`）的区域：
- **桌面端**：一行集成 `What are you doing?` 输入框 + `Tag / Category` 胶囊 + `Expedition` 绑定开关（绑定时显示进度条与发金币标识）+ 实时时钟 + `Play / Pause / Stop / Switch`。
- **移动端窄屏**：紧凑胶囊显示当前事件与实时计时，点一下通过 `PopoverPortal` 原地展开编辑事件、Tag/分类与 Expedition 绑定（避免压字与裁切）。
- 右侧原有的 `WorkstationStatusChip`、等级/XP、金币、云同步状态按钮全部保留。

---

### 4. 独立 `Ledger` 一级页 + 移动端 6 格底边栏

- **路由与导航**：新增 `/ledger`，加入桌面左侧边栏与**移动端 6 格底边栏**（`Sanctum` / `Dungeons` / `Explore` / `Ledger` / `Merchant` / `Record`）。
- **`Ledger` 页纯粹做账本与自我复盘**（不放重复的顶部计时条）：
  1. **Point Chain（时间点链式表）**：只需录开始时间点（`1018` 自动变 `10:18`）+ 事件 + Tag/分类 + 独立 `Output` / `Note`；时长自动反推，修改时间点自动联动相邻边界，支持混合段滑块拆分（`Split`）与 `▶` 续计。
  2. **Quick Paste & Excel Import**：支持手机/本子流水速记粘贴与 `.xlsx` 文件直导。
  3. **Self-Analytics（面向自己的个人复盘看板）**：
     - 多日 24h 连续色彩条带矩阵（7 / 14 / 30 天纵向叠放）；
     - 7 大类清醒时长占比 + **点击大类下钻看 Tag 占比**；
     - 趋势折线图（含「当日已记录覆盖率 %」虚线）+ 周度对比表 + 核心产出墙（Output List）。
  4. **Categories & Tags Manager**：自由增删改大类、颜色与 Tag 归属。

---

### 5. 旧账本（`.xlsx`）直导 + 冲突处理（以旧账本为准）

- 复用项目已有 `jszip` 依赖，浏览器直接读取 `.xlsx`（及 `.csv` / TSV），零新增重型依赖。
- 自动映射原 6 分类到新 7 大类（`工作→Work`、`学习→Study`、`生活→Life`、`娱乐→Leisure`、`无意识度过→Drift`、`睡觉→Sleep`，导入预览可随时调整或按关键词自动挂 `Social / Tag`）。
- **冲突裁决规则（旧账本优先）**：
  - 凡旧账本覆盖的日期，`Ledger` 中**完全以导入的旧账本记录为唯一基准**，跳过该区间内有冲突/重叠的旧 `StudySession`，绝不重复叠加；
  - 原 `state.history` 保持无损不动，不破坏旧等级、金币与 Dungeon 累计进度；
  - 对旧账本日期之前无冲突的历史 `StudySession`，提供开关选择是否自动桥接进 `Ledger`。

---

## 三、实施进度对照（`v1.1.0` – `v1.1.3` 已落地底座）

| 阶段 | 具体改动范围 | 当前状态 |
| :--- | :--- | :--- |
| **Phase 1：数据底座 + 分类/Tag 联动 + 旧账本直导 + Ledger 页骨架** | `src/types.ts`、`src/lib/tags.ts`、`src/lib/ledgerUtils.ts`、`src/lib/ledgerExcelImport.ts`；`CategoryTagManagerModal.tsx`；`LedgerView.tsx`；`App.tsx` 侧栏与移动端 6 格底栏 `/ledger`。 | 已实现并包含单测 `tests/ledgerUtils.test.ts` |
| **Phase 2：顶部全局 Timer Bar + 正计时秒表 + 暂停记条** | `HeaderTimerBar.tsx`、`StopwatchPanel.tsx`、`useTimerStore.ts`、`Timer.tsx`、`ExploreView.tsx`、`App.tsx`。 | 已实现，正进入顶栏与 Explore UI 精修 |
| **Phase 3：复用 Start / End of the Day 早晚闭环** | `StartOfDayView.tsx` 起床锚点、`DailySummaryView.tsx` 折叠式未分类结算与 `Save & Sleep Now`。 | 已实现 |
| **Phase 4：Ledger 个人复盘可视化看板** | `LedgerAnalyticsPanel.tsx`（24h 条带矩阵、SVG 分类环 + Tag 下钻、覆盖率趋势、周对比、产出墙）。 | 已实现，正进入 Ledger UI 精修 |
