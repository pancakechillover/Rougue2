# v1.0.0 变更说明

> 2026-12-11 · schemaVersion 4 → 5 · 这份文档同时回答一个问题：**旧存档会被动成什么样，兼容有没有兜住。**
>
> v1.0.1 加了「Reward Chest Interval」设置和常量改名，v1.0.2 加了 `inventory` 死 id 清理；两者都不动 schemaVersion，差别已并入下文相关段落。

---

## 一句话

把奖励规则从「每次固定收益 × 各种乘数」改成「专注分钟 × 每分钟费率」，并删掉依赖旧规则才成立的四套东西：天赋树、任务、成就、时间换算设置。

---

## 一、规则变化

| 项目 | 之前 | 现在 |
|---|---|---|
| 金币 | 每次随机 5–15 × 时间块数 × 暴击 × 金币卡 | **专注分钟 × 1**（可调） |
| XP | 每次基础 100（或随机 50–150）× 时间块数 | **专注分钟 × 1**（可调） |
| 休息时间 | 可选「计入任务时长」 | **永不计入**，也不产生收益 |
| 收益单位 | "标准 session"（可配置时长） | **分钟**，"次"这个概念从规则和界面里一起消失了 |
| 每日目标 | 8 次 session | **200 分钟** |
| 复利项 | 暴击 / 天赋连击 / 金币卡 / 块数放大 | **全部取消**；库存 XP 卡仍只乘 XP |

每分钟费率在 **Settings → Timer → Session Reward Settings** 里改，Fixed / Random 两种模式，整数输入，Random 会按区间取一个费率。

### 25 这个数还留在哪

`LEGACY_MINUTES_PER_SESSION = 25` 现在**只是旧数据的换算系数**，不再是任何现行规则的一部分：

| 用途 | 位置 | 性质 |
|---|---|---|
| 旧次数字段换算成分钟：`completedSessions`、`totalSessions`、旧每日目标、旧远征计划 | `utils.ts` 的 `getDungeonTargetMinutes` / `getDungeonCompletedMinutes`，以及 `lib/expeditionPlan` 的 `sessions → targetMinutes` | **只为兼容**。新存档直接存分钟，这些函数一进就被 `typeof totalFocusTime === 'number'` 拦住，走不到 ×25 那个分支 |
| 新建例行任务单元格的默认专注时长 | `RoutineCellEditor.tsx`（`DEFAULT_FOCUS_MINUTES`） | **默认值**，可以手改 |

"每 25 分钟开一个宝箱"原本也是写死的 25，**v1.0.1 起变成设置项**：Settings → Timer → Session Reward Settings → **Reward Chest Interval**，默认 25，范围 5–240 分钟，`floor(专注分钟 / 间隔)` 个宝箱，至少 1 个。90 分钟专注、间隔 30 → 3 个宝箱。

这个设置只改开箱**频率**，不改每分钟值多少：金币和 XP 永远是「专注分钟 × 费率」。

---

## 二、删掉的功能

- **Talent Tree**：树、碎片、暴击、天赋触发弹窗。`talentPoints`（Talent Scrolls）**保留**并在升级时继续发放，暂时没有任何用途。
- **Quests / Achievements**：任务板、批量领取弹窗、通知设置。
- **Time-Based Calculation**：标准专注时长、标准休息时长、休息计入任务时长、旧的金币/分钟输入框。
- **金币道具**：`double_coin`、`coin_bonus_percent` 以及 `doubleGoldCards/Active`。
- **暴击**：`isCrit` / `critChance` / `critMultiplier` / `devCrit*`。
- **Developer 面板里按次覆盖 XP/金币的四个控件**（改由 Session Reward Settings 统一管）。

---

## 三、界面

- **时长统一**：超过 60 分钟一律写成 `3h20m`，数字加粗、`h/m` 更淡更小。16 个文件统一走一个组件。
- **Settings 搜索**：删掉两条死链（Time-Based Calculation、Performance Heatmap），补上 Session Reward Settings 等四条真实条目。
- **Expedition 计划**：tier 目标从「14 sessions」变成分钟；老计划按 25 分钟/次换算。
- **Economy Calculator**：删掉三条已经说反的建议（"时长不影响收益"、"练 50 分钟要把 Base XP 翻倍"、"天赋第 8 次爆发"）。

---

## 四、旧存档：到底动了什么

迁移集中在 `src/hooks/useGameState.ts` 的 `applyLegacyMigrations()`，按类别分六组。

### 1. 直接删除（`RETIRED_STATE_KEYS`）

| 字段 | 原因 |
|---|---|
| `quests` / `questHistory` / `unclaimedQuests` / `questNotificationStyle` / `bulkClaimResult` | 任务系统删除 |
| `talentShards` / `unlockedTalents` / `activeTalents` / `claimedDailyTalents` | 天赋树删除 |
| `devCritChance` / `devCritMultiplier` | 暴击删除 |
| `doubleGoldCards` / `doubleGoldActive` | 金币倍率删除 |
| `standardSessionMinutes` / `standardRestMinutes` / `includeRestTimeInTasks` | Time-Based Calculation 删除 |
| `devBaseXP` / `devMinXP` / `devMaxXP` / `devXpMode` / `devBaseCoins` / `devMinCoins` / `devMaxCoins` / `devCoinMode` | 改为每分钟费率，旧的按次覆盖删除 |

**真的删**，不是留着不用——留着会让旧构建读到时复活死 UI。

### 2. 改名（v5）

| 旧 | 新 | 说明 |
|---|---|---|
| `dailySessions` | `dailyFocusMinutes` | 这个字段早就在存分钟了，名字一直说"次数"。迁移按「字段存在」判断，不看版本号，所以手工改过的存档也能兜住。 |

### 3. 数值换算（v4，只在 `fromVersion < 4` 时执行一次）

| 字段 | 换算 |
|---|---|
| `dailyProgressGoal` | × 25（8 次 → 200 分钟） |
| `dailyProgressGoalConfig[*]` | 每个星期几各自 × 25 |
| `dailySessions` | × 25（当时还是次数） |

### 4. 读取时补算，旧字段留在原处（Dungeons）

Dungeons 存在**另一个 localStorage key**（`scholars_dungeon_state_dungeons`），从来没有版本号，也没有统一的迁移入口，所以只能在读取时补：

| 旧字段 | 新字段 | 规则 |
|---|---|---|
| `completedSessions` | `totalFocusTime` | `completedSessions × 25`，**只在 `totalFocusTime` 不存在时** |
| `totalSessions` | `targetMinutes` | `totalSessions × 25`，开放式任务不填 |

原来这里写的是"读取时换算，不写回"。这个说法只对了一半，准确说三件事：

- **补出来的分钟值会存下来。** 加载后的自动保存（`useEffect` 监听 `dungeons`）会把补好的对象整份写回 localStorage，所以第二次打开读到的已经是带分钟值的存档。
- **旧字段一个都不删。** 补算是 `{ ...dungeon, totalFocusTime: ... }`，其余字段原样带过去。`completedSessions` / `totalSessions` 会一直躺在存档里，回滚到 9.9.x 时老版本照样能读——这也是为什么不删比删干净更划算。
- **每次加载都兜底。** 万一某次补算没被保存下来（写失败、只读打开、从云端同步回来的是旧数据），下次加载还会再补一遍，不会出现"补了一次没存上就永远错下去"。

> ⚠️ 这里原本有个会静默丢数据的坑，已在本次修掉：`totalFocusTime` 是"有就优先"，而累加逻辑写的是 `(d.totalFocusTime || 0) + 本次时长`。一个只有 `completedSessions` 的老任务，一旦完成一次新 session，`totalFocusTime` 就从"不存在"变成"25"，读取端立刻改口，历史进度全部归零。
> 用真实存档量过（`scholars_dungeon_full_save_20261026.json`）：**139 个任务里 69 个处于这种状态，合计 23,314 分钟历史进度会被抹掉**。现在加载时就补上分钟值，这个坑不存在了。

### 5. 过滤与清洗

| 对象 | 处理 |
|---|---|
| `rewardPool` / `customRewardPool` | 过滤掉 `talent_shard`、`double_coin`、`coin_bonus_percent` 三种卡；只在原值是数组时才赋值（`parsed.x = undefined` 会盖掉默认值） |
| `history[*]` | 剥掉 `isCrit`、`triggeredTalents` 两个字段 |
| `inventory`（v1.0.2 起） | 剔除在两个池里都找不到卡片的 id——退役金币卡、以及以后在池编辑器里删掉的卡。**每次加载都跑**（不只迁移时），所以池编辑删卡留下的死 id 会自动清掉；存档没带池数组时跳过，防止误删默认池对应的 id |

### 6. 完全没动

`level` / `xp` / `coins` / `deathDefyingMedals` / `talentPoints` / `doubleXpCards`、整条 `history` 的数值（旧规则下发的 XP 和金币**不重算**）、`rewardHistory`、商店、抽卡池、工位记录、标签、时区与结算日设置、账号与同步信息。

---

## 五、兼容性结论

**兜住了的：**

- 迁移前自动备份原始存档到 `scholars_dungeon_state__backup_raw`（只有 `fromVersion < 5` 时才备份一次）。
- 存档 JSON 解析失败时不覆盖，原文另存 `scholars_dungeon_state__corrupt_raw`。
- 迁移幂等：换算挂着版本号，改名按字段存在判断，重复跑不会 ×25 两次。
- 每一步只碰自己负责的字段，互不干扰。
- 数字不会"跳"：所有次数都在第一次加载时就换算成分钟。

**知道但没改的（不是 bug，但要知道）：**

1. **Expedition 上的旧金币奖励不会自动清除，而且仍然真的发钱。** 实测存档（`scholars_dungeon_full_save_20261026.json`）：139 个任务里 **107 个**带 `type: 'coins'` 的奖励（多数 200 金币，小的 2 金币），`rewardCoins` 字段则全是 0。完成这些任务时它们照样进账——也就是说「专注分钟 × 费率」之外还留着一条一次性金币来源。Developer 面板的「Clear Expedition Coin Rewards」会同时扫 `rewards[]` 和 `rewardCoins` 一把清掉，需要手动点。没做自动删除是有意的：自动扣奖励比留着更危险。
2. **~~`inventory` 里残留退役卡片 id~~ 已在 v1.0.2 清掉。** 原状：库存里有 1 个 `coin_bonus_percent` 的死 id。现在加载时 `sanitizeInventory` 会把两个池里都找不到卡片的 id 全部剔除，旧存档加载一次即净，此后池编辑器删卡留下的孤儿 id 也会自动清。Vault 的三个计数器读的是各自独立字段（Talent Scrolls / 勋章 / Double XP 卡），不受影响。
3. **`pendingRewardChest` 里的选项是快照**——理论上可能包含已退役卡片，实际不存在。
   机制：一次专注结束时当场从当时的奖励池抽 3 张卡，把完整卡片内容连同 session 存进 `pendingRewardChest`；之后打开宝箱看的是这份存档，不回查奖励池。所以「迁移前攒着没开的宝箱」会留着旧卡。
   但核对过真实存档（`scholars_dungeon_full_save_20261026.json`、`scholars_dungeon_save_20261026.json`）：**`pendingRewardChest` 都是空数组**，一个没开的宝箱都没有。而迁移时 `rewardPool` 已经被过滤掉退役卡，之后新抽的宝箱只会从干净的池子里出。所以这条是纸上情形，不用管。
   （万一以后又退役卡片、而当时正好有延后开启的宝箱：选中旧卡的结果是库存多一个 id、奖励历史多一条记录、`claimHistory` 不更新、**没有任何加成**——收益代码里已经没有任何金币倍率分支。）
4. **`rewardHistory` 里的历史条目照原样展示**，包括已退役的 `itemType`。这是历史记录，不篡改。

**回滚：**

迁移会**真的删除**退役字段（任务、天赋、Time-Based 设置、旧的按次 XP/金币覆盖），所以降级到 9.9.x 之后这些东西不会自己回来。要回滚，先拿 `scholars_dungeon_state__backup_raw` 覆盖回 `scholars_dungeon_state` 再降级。存档有另行备份、旧代码在 GitHub 上，这条路是通的，不算风险。
Dungeons 不用管：它的旧字段两边都留着，降级后老版本读到的还是原样。

---

## 六、验证

`pnpm build` 通过；`tsc --noEmit` 干净；单测 **249/250**（唯一失败是 Clash fake-ip 把 `dav.example.com` 解析到 `198.18.0.0/15` 撞上 SSRF 黑名单的老假阳性，与本次无关）。

新增测试：

| 文件 | 条数 | 守什么 |
|---|---|---|
| `tests/sessionXP.test.ts` | 9 | 1 XP/分钟、24 与 26 分钟不跳档、50 = 25×2、random 边界、NaN 与负数、四舍五入只做一次 |
| `tests/expeditionPlan.test.ts` | 6 | 计划 tier 分钟优先、14 sessions → 350 分钟、缺省不产生 0 |
| `tests/dungeonMigration.test.ts` | 8 | 老任务进度不被清零、已存在分钟值不被覆盖、开放式无目标、垃圾输入不产 NaN |
| `tests/settingsSearchIndex.test.ts` | 8 | 每条搜索条目都对应真实渲染的锚点（防死链复发） |
| `tests/rewardChest.test.ts` | 6 | 默认 25 分钟一个宝箱、间隔越短宝箱越多、向下取整不多算、短场次至少 1 个、垃圾间隔回落到默认、最短间隔不刷屏 |
| `tests/inventorySanitize.test.ts` | 7 | 池里没有的 id 被剔、两个池的并集都算数、垃圾条目丢弃、非数组回落空、没池就不动、坏卡对象不算匹配 |

UI 验收脚本（都在 `.workbuddy/tools/`，仓库外）：`verify-per-minute-economy.mjs` 12/12、`verify-settings-copy.mjs` 9/9、`verify-simplification.mjs` 13/13、`verify-dev-clear-coin-rewards.mjs` 7/7。
