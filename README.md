# 户外足迹 Outdoor Trails

仅以 Garmin Connect Personal API 为数据源的个人多运动网站。支持跑步、徒步、越野跑、骑行；本地 SQLite 存储，不需要公网 IP、域名或 Webhook。

## 页面

- 总览 / Overview：全历史概要（固定双语 slogan，日间公园 / 夜间帐篷）→ 月历与共用活动地图 → 当月活动记录。月历按本地日期显示每日里程，概要里程按公里向下取整且不分组，概要次数为“次 / 累计”（英文 Total activities）；切月清空日期、选择和页码；点日期筛选，再点恢复整月。月统计不随单日筛选变化。
- 活动记录固定每页 16 条，按活动本地开始时间倒序；地图默认显示本页最新活动，点击记录切换，无 GPS 时如实显示空态。手机记录竖向拆行，分页居中。
- 轨迹 / Tracks：类型、年份筛选；真实概要和近似分组 SVG 形状，×n 为组内活动数。初次不加载地图；选中后在当前行下面展开一张共用地图，再点或收起关闭；底部自动按 60 组续载，失败可重试。下载图标位于年份筛选之后，按当前类型和年份导出。
- 回顾 / Review（仍为 /summary）：默认当前年与跑步，支持运动类型和年份；年度概要、一张里程趋势图、倒序月度明细、最远 / 最长时长 / 最高爬升活动纪录。全部类型不混合展示配速与心率；骑行使用均速；缺失表现指标不画成零。全部年份时按年绘图，账本保留 YYYY-MM。
- 月度明细可展开对应真实活动，纪录和月度活动在当前页面打开地图弹层；Esc / 关闭 / 点击遮罩关闭，恢复原焦点、筛选、展开状态和滚动位置。
- 全站明暗主题与中英文各一个切换按钮，保留本地偏好。地图含缩放、定位轨迹、全屏；无 token 或底图失败时保留真实 GPS 预览与重试，无 GPS 不伪造路线。

## 环境和启动

需要 Node.js **22.11 或更新版本**、npm，以及能够主动访问佳明国际区 API 和 Mapbox 的网络。Node 22 的内置 SQLite 需要 `--experimental-sqlite`，启动命令已包含该参数。无需安装独立数据库。

```sh
npm ci
cp .env.example .env
# 编辑本地 .env，填写自己的凭证
npm run geo
npm run sync -- --full --all --streams=20
npm run build
npm start
```

访问 **http://localhost:3001**。开发时运行 `npm run dev`，前端地址为 http://localhost:5173；Vite 代理 `/api` 到 3001。生产运行会同时提供前端和 API。

用户提供的凭证只应放在本地 `.env`。`.env`、整个 `data/` 中的 SQLite、活动导出、刷新后的令牌、备份，以及 `dist/` 都被 Git 忽略。克隆代码不会带上任何人的凭证和运动数据。

### Garmin Personal API 配置

在 [Garmin Connect](https://connect.garmin.com/) 账号设置中创建 Personal API Key，只需开启 **Activity 读取**；本项目不读取健康、睡眠等其他数据。

```dotenv
GARMIN_PERSONAL_API_KEY=your_personal_api_key
GARMIN_API_BASE_URL=https://personal.connectapi.garmin.com
GARMIN_REQUEST_INTERVAL_MS=1000
GARMIN_PAGE_SIZE=50
GARMIN_PAGES_PER_BATCH=4
GARMIN_FILES_PER_BATCH=20
SYNC_ENABLED=true
```

默认使用**国际区** `.com`，必须与 Key 的账号区域一致。只有中国区账号才改为 `https://personal.connectapi.garmin.cn`。API Key 仅由后台读取，前端不会收到 Key 或访问令牌；没有账号密码登录、OAuth 回调或 Webhook。

后台用 API Key 换取有效期约 24 小时的 Bearer token，提前 5 分钟重新获取，并缓存在本地 `data/garmin-token.json`。API Key 自身的有效期由创建时的选择决定；过期后更新 `.env`、重启服务并手动运行一次同步即可恢复。不要提交该文件或令牌缓存。

活动概要来自活动列表/详情，GPS、逐点心率、海拔和时间来自原始 ZIP 内的 FIT（兼容 TCX/GPX）。FIT 使用 Garmin 官方 `@garmin/fitsdk` 解析。无 GPS 的活动仍保留概要和可取得的心率，不伪造路线。

### Mapbox 配置

```dotenv
MAPBOX_TOKEN=your_public_pk_token
```

使用 `pk.` 开头的公开 token，最小权限并限制到实际访问地址。浏览器必须获得公开 token 才能加载地图，但 token 不写入 Git 或构建产物，而是从本地后台 `/api/config` 读取。不需要 Mapbox secret token。没有 token 或底图失败时显示本地 GPS 轨迹预览，其余模块保持可用。

### 手机、局域网与访问控制

默认后台绑定 `127.0.0.1`。要让同一局域网内的手机访问，修改 `.env`：

```dotenv
HOST=0.0.0.0
SITE_USER=choose_a_username
SITE_PASSWORD=choose_a_strong_password
```

在手机访问 `http://电脑局域网IP:3001`。需要可信 HTTPS 的环境可自行配置本地反向代理和证书。正式微信与机型兼容性需部署后实机确认；本仓库没有声称完成真机测试。

默认 `ACCESS_MODE=private`，页面可包含本人授权可读的私人活动，**不要将无认证的私人模式直接暴露至互联网**。如果作为公开展示站运行，使用 `ACCESS_MODE=public` 后重新全量同步：仅展示佳明明确标为 `public`、内部归一化为 `everyone` 的活动；未知可见性先排除。授权权限与公开展示资格是两件事。

## 历史和日常同步

```sh
# 首次导入全部历史概要，每批最多 4 页、每页 50 条；不立即下载原始文件
npm run sync -- --full --all --streams=0

# 补齐所有待处理原始运动文件，每批 20 条
npm run sync -- --files-only --all --streams=20

# 也可以一次完成概要和文件，仍按上述批次请求
npm run sync -- --full --all --streams=20

# 只处理一批，便于分次运行；再次执行从持久化进度继续
npm run sync -- --full --pages=4 --streams=20
npm run sync -- --files-only --streams=20

# 最近 7 天扫描；离线缺口超过 7 天时自动扩窗
npm run sync -- --streams=20

# 全历史核对，只为新增/变化活动补文件
npm run sync -- --reconcile --all --streams=20

# 指定一条活动；--force 会重新下载该活动原始文件
npm run sync -- --id=YOUR_ACTIVITY_ID
npm run sync -- --id=YOUR_ACTIVITY_ID --force

# 日期按北京时间解释；佳明列表的 startDate/endDate 都包含当天
npm run sync -- --from=2025-01-01 --to=2025-02-01

# 更新边界文件后重建地理归属和缩略图
npm run sync -- --rebuild

# SQLite 一致性备份，输出至 data/backups/
npm run backup
```

每条概要按佳明活动 ID 唯一保存，**存在则更新，不直接忽略**。完整轨迹复用本地缓存；活动里程、时间、起终点等轨迹相关字段变化时，重新排队读取详情和原始文件。手动 `--force` 可修复摘要未变化的历史轨迹编辑。

本地数据文件均不提交 Git：

| 路径 | 内容 |
| --- | --- |
| `data/garmin.sqlite` | 佳明概要、源 JSON、逐点数据、队列、分页进度、同步状态 |
| `data/garmin-token.json` | 带 Key/区域指纹的令牌缓存 |
| `data/activity-files/` | 原始运动 ZIP；中断后避免重复下载 |
| `data/garmin-details/` | 活动详情缓存 |
| `data/activities-export.json` | CLI 每批生成的本地概要导出，不含凭证 |
| `data/backups/` | 一致性数据库备份 |

新建独立的 `garmin.sqlite`，避免与旧数据源的活动 ID 混用；原有本地数据库不会自动删除。备份或迁移时保护 `.env`、令牌和整个 `data/`。原始文件缓存用于重解析，不应公开发布。

启动 `npm start` 后：

1. 每天 **Asia/Shanghai 00:00** 主动扫描最近 7 天，调度每 30 秒检查；启动或唤醒后补当天漏跑的任务。主机睡眠/关机期间无法执行。
2. 每页完成后保存分页位置，批次完成后释放锁；进程退出、断网后可恢复。全量未完成前持续处理历史分页。
3. 新活动、缺失轨迹进入 SQLite 持久化队列，后台每轮最多补 20 条。已完成文件不会每天重复下载。
4. 请求默认至少相隔 1 秒，批次之间 CLI 暂停 2 秒。**这是本项目的保守限速，不代表佳明承诺的固定额度。** 429 优先遵循 `Retry-After`，否则等待 60 秒；临时错误按 1/5/30 分钟退避。
5. `--all` 自动继续正常分页和文件批次；若当前批次无进展或遇到额度冷却则保存进度退出，服务运行时会继续尝试，也可稍后重跑同一命令。
6. 同一数据库仅允许一个同步任务；崩溃锁 3 分钟后过期。不要同时启动 CLI 和后台同步，可用 `SYNC_ENABLED=false` 暂停后台任务。
7. 离线超过 7 天时，从上次成功位置扩大扫描；每月第一次额外核对全部历史，发现窗口外补传、修改和删除候选。
8. 完整列表中缺少本地活动时，单独查询该 ID；确认 404 后撤下展示，列表超时或失败不会删除历史。
9. 原始文件 404/格式不支持时保留活动概要，并记录无轨迹状态；损坏文件或临时解析失败保留重试队列。非四种运动保留原始概要但不计入页面统计，异常源记录单独留档。
10. 成功的每日调度生成一致性备份，保留最近 7 份日备和 4 份周备；手动备份不自动清理。API Key 失效时暂停自动重试，更新 Key、重启并手动同步后恢复。

佳明 `startDate/endDate` 按**活动发生的本地日期**筛选，不是上传时间或最后修改时间。今天补传三个月前的活动，需要月度核对或指定 ID/日期导入。日期参数的结束日包含当天，不适合按精确秒裁切活动。

调度依赖后台进程持续运行。如果改用操作系统计划任务执行 CLI，请设置 `SYNC_ENABLED=false`，避免两套计划争用。API Key 只用于本人授权数据的读取，不提供多账号管理或其他数据源入口。

## 数据口径和实现

- 前端：React、TypeScript、Vite，主题变量与响应式原生 CSS；无需额外组件库。Recharts、Mapbox、地图 CSS 和图像导出按需加载。
- 后台：Node.js、Express、内置 SQLite。概要/源记录与详细流分离，WAL、唯一键、索引、事务、持久化任务、运行锁。
- 缓存以数据版本、页面和筛选为键；数据修改时失效。首屏不携带全历史逐点 GPS 或心率数组。
- 里程为米累加后转公里；界面时长保留佳明 elapsedDuration（经过时长），不悄悄替换为移动时长。配速为有效总移动秒/对应总公里，不平均活动配速；骑行均速由同一有效移动口径换算。心率仅纳入有效心率且正时长的活动，以 movingDuration 为权重，缺失或非正时回退 elapsedDuration；这是活动平均心率的近似加权，不是逐秒心率平均。缺失时长不补零；最快配速是最快单次活动平均配速。
- 日期依据活动本地开始日期，跨午夜归开始日期，周为 ISO 周与 ISO 周年。缺失心率/爬升显示 `—`，不伪造为 0。
- 国家和中国省级地区按活动起点离线点落区识别；无 GPS 或边界数据不完整时归属未知。Natural Earth 110m 边界为概览精度，小岛和边界附近可能未知；可替换更精细的合法边界后重建。
- 路线墙按运动类型、起终点各轴 0.005° 邻近阈值和 2km 距离桶近似聚合；不宣称路线完全一致。服务端空间分桶避免每次手机访问做全量两两比较。缩略图使用 Mercator 比例，不横向拉伸。
- 年度纪录返回真实活动 ID 与数值，采用单次距离 / 经过时长 / 爬升最大值；并列时按既有最新活动顺序取首条。不含目标、连续记录或多数据源导入入口。

边界数据通过 `npm run geo` 下载到本地：省级边界来自[阿里云 DataV](https://datav.aliyun.com/portal/school/atlas/area_selector)，世界边界来自 [Natural Earth](https://github.com/nvkelso/natural-earth-vector)。下载数据使用时遵循各来源条件；仓库不重新分发这些文件。底图保留 Mapbox 必需署名。

## Docker

```sh
docker compose up --build -d
docker compose exec app npm run geo
docker compose exec app npm run sync -- --full
```

`data/` 持久化挂载，凭证由本机 `.env` 注入。Compose 默认仅将端口发布到宿主机回环地址；局域网访问需自行调整端口绑定和认证。不要将本地 data 挂载目录直接作为静态站点发布。

## 项目说明

本实现以已确认的 [V1.2 需求文档](docs/requirements-v1.2.docx) 为页面功能基线；页面以 [2026-12-04 设计定稿](docs/design-handoff/design-spec.md) 为准；需求文档未改动。早期样式参考 [running_page](https://github.com/yihong0618/running_page)，主体独立实现，使用新代码替换仓库原有项目。

初次改造按要求未运行测试；后续修复已按用户新要求补做测试。运行 `node --test scripts/review.test.mjs` 检查数据口径与本地 API（需后台运行），在 Windows Chrome 环境运行 `node scripts/browser-check.mjs` 检查页面交互、多尺寸主题语言组合并将截图保存在本地 `output/design-check/`（含私人活动信息，已忽略 Git）。`npm run build` 只做 TypeScript 无输出编译和生产打包，不写入旧的 tsbuildinfo 缓存。性能门槛和真机兼容性仍属于待验收目标，不把构建成功等同于功能验收通过。

## English quick start

Node.js 22.11+, `npm ci`, copy `.env.example` to `.env`, configure your Garmin Personal API key (international region by default) and Mapbox public token, then run `npm run geo`, `npm run sync -- --full --all`, `npm run build`, `npm start`. Open http://localhost:3001. All credentials, SQLite files, tokens and personal exports remain local and are ignored by Git. No public webhook endpoint is required. Only Activity resources are read. Original FIT/TCX/GPX files supply GPS and detailed heart-rate samples. Expired API keys must be renewed in Garmin Connect.

后台源码变更后需重启 `npm start` 进程；只刷新浏览器不会更新正在运行的 Node 接口。回顾页会对旧版接口响应给出重启与重试提示。

前端不再每分钟轮询或自动清空页面；后台同步调度不变，新数据在用户重新载入页面时读取。页尾只显示上次成功同步时间。重新从其他页面进入轨迹时，筛选和地图选择恢复初始状态。月度明细的均值只对单一运动类型展示；全部运动时提示先选类型。图表只画里程，悬停显示该期次数、总里程、总时长。手机活动记录与月度明细在每条记录内保留可见字段标题。亮色地图使用矿物白与灰绿配色，暗色地图保持原样。

地图活动信息统一为单行（时间、运动类型、里程、移动配速、时长）；窄屏完整内容超宽时在信息栏内横向滑动，保留可读字号和全部真实字段。亮色 Mapbox 样式在创建地图或切换主题前完成配色，缓存已处理样式；不在地图加载后再染色，暗色默认样式不变。

手机活动记录采用“完整时间 → 图标与活动名 → 五列带标题指标”的布局。地图活动信息使用运动类型名称，署名直接显示完整文字，不显示紧凑信息切换入口。

品牌默认中文“户外足迹”、英文“Outdoor Trails”；导航“总览 / Overview”，浏览器标题跟随页面与语言切换。SITE_NAME 保留自定义中文名（旧默认“运动足迹”自动迁移），可选 SITE_NAME_EN 自定义英文名。亮色背景采用已确认的低视角灰绿公园跑道 A 图，暗色背景仍为无人山间帐篷。
