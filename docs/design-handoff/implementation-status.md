# 三页改造实施记录

更新日期：2026-12-04。设计依据：design-spec.md 和五张 references；文字定稿优先。应用 design-taste-frontend 与 ponytail，沿用已确认的配色、布局、React / TypeScript / Mapbox / Recharts 技术栈，不随机重做品牌或添加营销落地页效果。

## 当前实现

- 共用矿物白 / 冷墨色令牌、双语导航与两枚持久化切换按钮，保留 /tracks、/summary。
- 首页 M2 固定 slogan、真实全历史概要，日间无人公园步道 / 夜间无人山间帐篷；桌面概要到中间行 64px，中间行到记录 64px，手机 32px。七列月历显示完整年月、每日累计里程；整月统计独立于日期；月份、日期、16 条分页、活动与地图联动，空结果清空旧 GPS。首页删除旧热力图、足迹、独立年度和距离筛选 UI。
- 地图继续使用原有详情请求、延迟加载、IP 粗定位、Mapbox 生命周期、真实 SVG 降级与重试，三页共用。统一主题轨迹色、底部两行活动信息（本轮已移除街道 / 卫星切换），移除外部重复概要；fitBounds 为底部信息预留空间，ResizeObserver 随容器适配。没有 GPS 如实显示状态，未补齐的轨迹继续提示。
- 轨迹保留原有近似分组与每批 60 组接口；初始不挂地图，形状只显示真实 SVG 与 ×n；桌面 hover / focus 提示时间与距离；选中地图跨列插在所在行后，列数随容器变化；触底加载、请求中保护、去重、取消过期请求、失败重试、末尾提示；筛选和数据版本变化重置墙。下载图标放在年份筛选后，底部不再提供导出入口。
- 回顾默认当前年与跑步，仅保留里程趋势、月度明细与按需展开的真实活动、三个附带 activity.id 的纪录；全部类型隐藏混合表现，骑行显示移动均速，缺失配速 / 心率不补零；全部年份按年趋势并保留账本完整年月。
- 纪录与账本活动在回顾页居中 / 手机近全屏弹层复用地图，支持 Esc、遮罩关闭、焦点限制、关闭后恢复焦点与页面状态。
- 最小后端聚合修改：dashboard records 约束月份；stats 心率按有效移动时间加权，回退正经过时长；缺失时长 / 爬升不伪造为零；summary 提供年度概要、趋势、月账本和纪录 ID。原有 SQLite、认证、同步、原始文件缓存、公开活动过滤、地理接口、部署保留。
- 删除旧 Heatmap / Footprint 前端组件、SummaryItem 周期卡片、Metrics / SummaryMetrics 旧信息组件、summaries 旧周期聚合、无调用的颜色与日期格式帮助函数。保留相关后端地理能力和头像端点以避免无关 API 删除。

## 素材与来源

两张图片均由内置 image_gen 新生成，是独立场景素材，不是参考整页截图或真实个人活动照片；未下载第三方照片。

- public/images/park-path.png：已实际查看，林荫绿地、弯曲公园铺装步道、晨光，无人。首个生成请求要求公园和帐篷两个独立文件，并明确若只能返回一张则只生成公园；结果为单张公园照片。
- public/images/mountain-tent.png：已实际查看，冷色山景、右侧暖光帐篷，无人。

最终提示词要点（内置工具，未使用 API / CLI）：

公园：Wide horizontal natural editorial photograph of an EMPTY leafy urban park jogging path, winding asphalt footpath, green grass and trees in soft morning daylight, no people, no silhouettes, no athletic stadium, mineral cream and forest green palette. No text, logos, UI, collage or borders.

帐篷：Independent website hero photo, wide horizontal 16:9 landscape, a single warm orange tent glowing softly on a mountain campsite at dusk, layered cool blue mountain silhouettes in distance, deep ink teal sky, natural realistic photography, tent on right third and quiet mountain landscape on left. Absolutely empty campsite: no people, no silhouettes, no human figures, no text, no logos, no UI.

## 构建与验证边界

首次改造按当时要求未运行测试。用户后续反馈回顾崩溃并明确要求整体样式检查和测试，以下记录替代初次未验证状态。技能中针对营销站的随机配色、整屏 section、效果抽签不覆盖本项目已经定稿的应用结构。

第一次 npm run build 因旧 tsconfig.tsbuildinfo 无法写入而停止；不写缓存的 npx tsc --noEmit --incremental false 与 npx vite build 均通过。单 tsconfig 项目已将 npm run build 改为 tsc --noEmit && vite build，避免不必要的构建缓存文件写入。最终 npm run build 已通过（TypeScript + Vite 生产打包，655 模块）；未出现缺失素材提示，仅保留 Mapbox 体积警告。

已知依赖体积提示：Mapbox 动态模块超过 Vite 默认 500kB 警告阈值，继续按需加载，不在此次改造更换地图架构。

## 后续恢复入口

代码、素材和文档已保存在工作区，未提交 Git，未触碰用户原先未跟踪的设计稿内容。若后续继续，先看 git status 和本文，本次已获准并完成浏览器 / 真实数据验收；无需重新实现页面或重建数据库，也无需重新生成已落盘素材。


## 2026-12-04 反馈修复与实测

### 回顾报错

实际监听 3001 的旧 Node 进程返回 total/cards/years/version，新前端读取 stats/trend/months/records 导致错误边界触发。已确认项目进程并重启加载新接口；新前端对旧形状响应提供可操作的重启 / 重试提示，不再整页崩溃。HTML 响应设置 no-cache，避免发布后继续读取缓存的旧入口；哈希资源保留长期缓存。

### 首页与三页样式

对照 home-layout-reference 重新校准 M2 概要高度、数据垂直位置、桌面文字 / 数字比例、照片上下渐隐、橙色次数；保留文字定稿规定的 64px 桌面 / 32px 手机模块间隔，以及两侧箭头夹完整年月。手机记录改为日期名称一行、指标自然换行的紧凑形式，不再把每个指标拆成整行。轨迹下载按钮移至年份之后，去掉底部折叠导出及遗留样式。

实看截图发现 Mapbox 动态 CSS 的 position:relative 覆盖 .map-engine，造成容器零高度；已用 .route-panel .map-engine 提高定位规则优先级。还修复了底图尚在加载时 route paint 被跳过且永不补画的问题：在 idle 后重试，最终截图已实际看到底图和珊瑚色真实 GPS 轨迹。

### 测试结果

- npm run build：通过；仅原有 Mapbox 大包提示。
- node --test scripts/review.test.mjs：5/5，通过。覆盖加权 HR、缺失值与真实零、年度十二个月、跨年账本、真实 dashboard 月份范围、纪录 ID 与详情数值一致性。
- node scripts/browser-check.mjs：58/58，通过。真实生产页面，独立无界面 Chrome，缓存禁用；四种宽度 1440 / 1024 / 390 / 360 × 明暗 × 中英文 × 首页 / 轨迹 / 回顾，确认主题语言实际生效、页面无横向溢出、所检区域无裁切。包括指标切换、账本展开、弹层焦点 / Tab / Esc 与恢复、首次无地图、行内地图开合、触底追加、月份 / 日期 / 分页联动、空月跨年、手机弹层尺寸、旧后台响应保护；未捕获到未处理浏览器异常。
- node scripts/browser-check.mjs --maps-only：6/6，通过。地图具有实际可见尺寸，底图与真实路线已截图目视复核；缺 token 时使用真实 GPS SVG，无 GPS 不画路线；旧 API 保护；下载接口按运动和年份过滤。缺 token / 无 GPS / 旧 API 状态仅在测试页面拦截响应，未修改数据库或配置。
- design-taste-frontend shoot.mjs 已在独立无界面 Chrome 保存实际首页截图；受限权限的首次尝试超时，提升权限后成功。未将营销整屏 / 随机效果 gate 作为已定稿运动应用的验收标准，未声称该 gate 通过。

结果与截图保存在本地 output/design-check/；这些文件含真实私人活动信息，已加入 .gitignore，未上传。重点图：home-map-settled.png（最终可见底图与 GPS）、home-390-light-zh.png、review-1440-light-zh.png、tracks-390-dark-en.png、review-modal-mobile.png。browser-results.json 和 map-results.json 保存逐项结果。

范围限制：上述为桌面 Chrome 的响应式与交互实测，尚未做真实手机 / 微信浏览器验收；卫星底图外部服务可用性未穷尽验证。


## 本轮细节调整（2026-12-04）

以用户最新指令覆盖旧交接中相冲突的页面展示：

- 移除所有活动地图的街道 / 卫星切换及相关状态、样式；保留缩放、定位轨迹和全屏。亮色底图采用矿物白土地 / 灰绿水域，暗色底图不改。
- 删除前端每分钟同步状态轮询以及遗留全局刷新监听。后台同步、存储、缓存架构与计划任务保持不变；页尾仅显示上次成功同步时间，其他同步详情与品牌 / 私人状态页尾移除。
- “月度账本”更名“月度明细 / Monthly details”。用户最终确认均值仅按单一运动类型计算；默认进入回顾为跑步。全部运动时不显示混合均值，并提示先选择类型。
- 月度 / 年度趋势仅保留里程，删除右上角指标按钮及配速 / 心率趋势逻辑。悬停显示完整期名、活动次数、总里程、总时长，随语言切换。
- 年度纪录的查看按钮紧邻所属纪录；手机月度明细每条内显示月份、次数、里程、时长、平均配速 / 均速和平均心率字段标题。
- 轨迹概要三项共行并垂直对齐，概要公里数无逗号且向下取整；从其他页进入（包括浏览器历史跨页进入）清空筛选和地图选择，同页筛选继续工作。
- 首页月历概要居中，累计次数显示“550次 / 累计”（实际数值动态）与“550 activities / All time”；概要公里数无逗号且向下取整。活动记录恢复完整 YYYY-MM-DD，手机每条保留可见字段名。

此轮为前端调整，无需更换同步或统计聚合接口；缺失指标继续显示 —，地图不补造 GPS。测试与截图仍保存在本地 output/design-check/。

本轮验证结果：生产构建通过，数据 / API 测试 5/5，多尺寸主题语言及交互回归 63/63，反馈专项 7/7。专项实际静置页面 61.5 秒，未新增 API 请求，回顾根节点未重新挂载；中英文 tooltip 的三个统计字段均实测。手机字段标题截图：feedback-records-mobile.png、feedback-monthly-mobile.png；趋势提示截图：feedback-tooltip-zh.png、feedback-tooltip-en.png。初次无 GPS 检查等待到了“加载中”而过早断言，已将测试等待条件改成明确的 GPS 空态，最终整轮通过。
亮色地图专项 6/6 通过，已目视核对 home-map-settled-light.png 中矿物白土地、灰绿水域和真实森林绿轨迹。暗色模式未改配色。


## 地图单行信息与首帧配色（2026-12-04）

- 首页、轨迹行内展开、回顾弹层共同使用单行信息栏，包含活动时间 / 名称 / 里程 / 移动配速 / 经过时长。实际 360px、390px 手机无法同时完整容纳所有字段，采用栏内横向滑动并支持键盘聚焦，保持正常字号；没有删除数据或让整页横向溢出。
- 首页记录以原始 localStart 的 YYYY-MM-DD HH:mm:ss 精度单行展示，不补造源数据没有的秒数；移除每条时间前重复 Date 标签。
- 累计次数英文改为 Total activities，中文继续“次 / 累计”。
- 新增 src/map-style.ts，在初始化前读取并变换亮色样式 JSON，保留数据源、地图署名相关元数据及原有非色彩属性，禁止配色插值过渡。相同公开 token 的亮色样式请求共享缓存，失败可重试，调用方获得独立样式对象；暗色继续原样使用 dark-v11。移除 paint 中事后染色，也避免 ready 状态引发重复 setStyle。
- npm run build 通过；scripts/map-style.test.mjs 两项通过；scripts/browser-check.mjs --single-line-only 33/33 通过，覆盖 1440 / 1024 / 390 / 360、亮色中文 / 暗色英文、全部三种地图容器与完整记录时间，未捕获浏览器未处理异常。
- 截图：output/design-check/single-line-light-map.png、single-line-home-390.png、single-line-records-390.png、single-line-tracks-390.png、single-line-review-390.png。窄屏截图可能截取于底图尚在加载阶段，最终桌面截图已核实真实底图与路线。结果 single-line-results.json；截图含私人信息，不进入 Git。尚未做真机触控验收。


## 运动类型、署名入口与手机记录布局（2026-12-04）

按用户所附手机截图修改：活动记录保持完整时间独占一行，第二行为运动图标 + 原始活动名称，下方五列为里程 / 配速 / 爬升 / 心率 / 时长，各自保留标题。删除此前重复的运动 / 活动名称字段标签。与图片不同的统计数字、活动名称和时长仍来自真实数据，不照抄截图值。

三种地图容器的信息栏改为时间 + 双语运动类型（跑步、骑行等），不再显示活动名称；缩小标题、指标、图标与数值间距，390px 实际样例已完整同排，特别长的内容继续保留栏内横向查看能力。

地图仅创建一个强制完整文字的 AttributionControl（compact:false），禁用默认自动折叠控件，去除窄屏信息图标，不隐藏 Mapbox / OpenStreetMap 来源署名。手机实测 0 个可见署名切换按钮、1 个署名控件，来源链接保留。

生产构建通过；浏览器专项 38/38，通过 1440 / 1024 / 390 / 360、亮色中文与暗色英文、首页 / 轨迹 / 回顾地图、完整时间及手机五列指标无溢出检查。截图：output/design-check/single-line-records-390.png（新版手机列表）、attribution-mobile.png（实际底图与完整署名）、single-line-home-390.png。结果 single-line-results.json。未做真机触控验收。


## 品牌定名与 A 图落地（2026-12-04）

用户选定 A 图并授权提交和推送。public/images/park-path.png 已替换为低机位灰绿公园跑道，源文件为内置 image_gen 候选 A（exec-1d22941a-2690-4a23-98bd-5d12621618bf.png）；SHA-256 比对一致。暗色帐篷不变。

品牌中文“户外足迹”，英文“Outdoor Trails”；导航“总览 / Overview”。三页浏览器标题包含对应语言的完整页面名称和品牌名。后端 config 增加可选英文名 nameEn，保留自定义 SITE_NAME，旧默认“运动足迹”自动映射新名，无需改动本地 env。可选 SITE_NAME_EN 可提供自定义英文名。

构建通过，数据与地图样式测试 7/7，命名专项浏览器检查 31/31（含地图降级检查）。覆盖 1440 / 390、明暗和双语三页标题、即时语言切换与背景主题对应；A 图哈希一致。

提交范围为本次已确认的三页实现、文档 / 参考图、生产素材与测试源码。data、env、构建输出、私人截图及 Chrome profile 均不纳入提交，已有 env 示例不修改。
