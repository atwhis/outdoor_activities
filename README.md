# 运动足迹 Outdoor Activities

仅以 Strava 为数据源的个人多运动网站。支持跑步、徒步、越野跑、骑行；本地 SQLite 存储，不需要公网 IP、域名或 Webhook。

## 页面

- 首页：个人概览 → 活动热力图 → 活动月历 → 足迹地图 → 路线地图 → 活动记录。月历包含当月次数、里程、移动时长。
- 活动记录：固定每页 16 条，上一页/下一页替换内容；手机每条占整行，内部换行展示五项指标。
- 轨迹墙：SVG 轨迹缩略图、近似路线聚合、次数、类型/年份/排序筛选、分批 60 组、全部筛选结果 SVG 图片导出。点击显示组内最近活动的实际路线。
- 汇总：年/月/ISO 周/Life，12 个周期分批加载；Recharts 图表按需挂载。
- 深色、浅色、跟随系统主题；中文/英文；手机横竖屏和微信浏览。地图使用 Mapbox dark-v11/light-v11，控件仅＋、－、全屏；不支持原生全屏时采用页内全屏。

## 环境和启动

需要 Node.js **22.11 或更新版本**、npm，以及能够主动访问 Strava 和 Mapbox 的网络。Node 22 的内置 SQLite 需要 `--experimental-sqlite`，启动命令已包含该参数。无需安装独立数据库。

```sh
npm ci
cp .env.example .env
# 编辑本地 .env，填写自己的凭证
npm run geo
npm run sync -- --full --streams=30
npm run build
npm start
```

访问 **http://localhost:3001**。开发时运行 `npm run dev`，前端地址为 http://localhost:5173；Vite 代理 `/api` 到 3001。生产运行会同时提供前端和 API。

用户提供的凭证只应放在本地 `.env`。`.env`、整个 `data/` 中的 SQLite、活动导出、刷新后的令牌、备份，以及 `dist/` 都被 Git 忽略。克隆代码不会带上任何人的凭证和运动数据。

### Strava 配置

在 [Strava API 设置](https://www.strava.com/settings/api)创建或查看应用，填写：

```dotenv
STRAVA_CLIENT_ID=your_numeric_client_id
STRAVA_CLIENT_SECRET=your_client_secret
STRAVA_REFRESH_TOKEN=your_refresh_token
STRAVA_REDIRECT_URI=http://localhost:3001/auth/strava/callback
```

API 应用必须为 Active。若返回 `Application:Status:Inactive`，先按 Strava 页面要求恢复应用访问；当前 Strava 官方要求创建应用具备订阅。修改本地代码或反复刷新令牌无法绕过此限制。

现有刷新令牌需要具备活动读取权限。需要重新授权时，先启动后台，在**同一电脑**浏览器打开 http://localhost:3001/auth/strava ，完成 `read,activity:read_all` 授权，再执行历史同步。回调由浏览器跳回本机，不需要公网入站访问；不要在另一台手机上打开该 localhost 回调。凭证和 OAuth state 仅由后台处理。

轮换后的 refresh token 自动保存到 `data/tokens.json`，后续优先使用该文件，不必把新 token 复制回 `.env`。迁移时同时保护和迁移该文件。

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

默认 `ACCESS_MODE=private`，页面可包含本人授权可读的私人活动，**不要将无认证的私人模式直接暴露至互联网**。如果作为公开展示站运行，使用 `ACCESS_MODE=public` 后重新全量同步：仅展示 Strava 明确标为 `everyone` 的活动；未知可见性先排除。授权权限与公开展示资格是两件事。

## 历史和日常同步

```sh
# 首次全历史概要；先让历史页面可用，不立即补数据流
npm run sync -- --full --streams=0

# 全历史校验，顺便补最多 30 条详细数据流
npm run sync -- --reconcile --streams=30

# 正常最近 7 天扫描；失败或停机缺口超过 7 天会扩窗
npm run sync -- --streams=30

# 指定一条活动
npm run sync -- --id=YOUR_ACTIVITY_ID

# 强制重新读取该活动已经保存的详细流
npm run sync -- --id=YOUR_ACTIVITY_ID --force

# 指定北京时间日期范围，结束日期不包含在本轮范围内
npm run sync -- --from=2025-01-01 --to=2025-02-01

# 更新边界文件后重建地理归属和缩略图
npm run sync -- --rebuild

# SQLite 一致性备份，输出至 data/backups/
npm run backup
```

同步会生成本地 `data/activities-export.json`，包含已导入可展示活动概要，不含 OAuth 凭证；完整逐点数据在 SQLite 的 streams 表中。文件不进入 public 目录，也不提交 Git。

启动 `npm start` 后：

1. 每天 **Asia/Shanghai 00:00** 主动扫描最近 7 天；30 秒调度分辨率。默认不注册任何 Strava Webhook。
2. 每个源活动 ID 只有一条记录。新增则插入；相同则只更新检查时间；内容变化则更新、刷新数据版本及缓存。缺失字段不会清空已有详情。
3. 新活动和缺失轨迹进入 SQLite 持久化队列。完整流通常复用，不每天重新下载全部历史 GPS。
4. 失败保留分页检查点和任务，网络错误退避，额度不足等待下一窗口；重启后继续。程序同一账号只允许一个同步任务，崩溃锁 3 分钟后过期。
5. 启动或唤醒后检查错过的日期；离线超过 7 天时从上次成功位置扩大扫描。机器关机或睡眠期间无法准点执行。
6. 每月首次运行额外核对全历史活动列表，用来发现补传的旧活动、窗口外修改和删除候选。不重新下载所有完整数据流。
7. 完整扫描中缺少某条本地活动时会再查询该 ID；单次超时或列表失败不会删除历史。确认不可读后撤下展示。
8. 每天成功调度后生成一致性备份，保留最近 7 份日备和 4 份周备；手动备份不自动清理。令牌文件和环境配置仍需另行安全备份。

Strava 的 `after/before` 根据**活动发生时间**过滤。例如今天上传三个月前的活动，日常 7 天窗口发现不了，需要月度校验或指定 ID/日期修复。不是按上传时间或最后修改时间查询。

调度依赖后台进程持续运行。也可以只用操作系统计划任务启动同步命令，但不要同时启用两套独立计划；应用的 SQLite 互斥锁仍会阻止重叠。后台另会每 30 秒尝试补齐最多 15 条到期任务，达到读取额度保留余量后暂停，后续窗口继续。API 应用被禁用或账号撤权后需先人工处理，再运行一次 CLI 同步恢复。

## 数据口径和实现

- 前端：React、TypeScript、Vite，主题变量与响应式原生 CSS；无需额外组件库。Recharts、Mapbox、地图 CSS 和图像导出按需加载。
- 后台：Node.js、Express、内置 SQLite。概要/源记录与详细流分离，WAL、唯一键、索引、事务、持久化任务、运行锁。
- 缓存以数据版本、页面和筛选为键；数据修改时失效。首屏不携带全历史逐点 GPS 或心率数组。
- 里程为米累加后转公里；时长为 moving_time。配速为有效总移动秒/对应总公里，不平均活动配速。心率按原项目采用有效活动平均心率的算术平均；最快配速是最快单次活动平均配速。
- 日期依据活动本地开始日期，跨午夜归开始日期，周为 ISO 周与 ISO 周年。缺失心率/爬升显示 `—`，不伪造为 0。
- 国家和中国省级地区按活动起点离线点落区识别；无 GPS 或边界数据不完整时归属未知。Natural Earth 110m 边界为概览精度，小岛和边界附近可能未知；可替换更精细的合法边界后重建。
- 路线墙按运动类型、起终点各轴 0.005° 邻近阈值和 2km 距离桶近似聚合；不宣称路线完全一致。服务端空间分桶避免每次手机访问做全量两两比较。缩略图使用 Mercator 比例，不横向拉伸。
- 不含目标、连续记录、个人最佳、日周期汇总或多数据源导入入口。

边界数据通过 `npm run geo` 下载到本地：省级边界来自[阿里云 DataV](https://datav.aliyun.com/portal/school/atlas/area_selector)，世界边界来自 [Natural Earth](https://github.com/nvkelso/natural-earth-vector)。下载数据使用时遵循各来源条件；仓库不重新分发这些文件。底图保留 Mapbox 必需署名。

## Docker

```sh
docker compose up --build -d
docker compose exec app npm run geo
docker compose exec app npm run sync -- --full
```

`data/` 持久化挂载，凭证由本机 `.env` 注入。Compose 默认仅将端口发布到宿主机回环地址；局域网访问需自行调整端口绑定和认证。不要将本地 data 挂载目录直接作为静态站点发布。

## 项目说明

本实现以已确认的 [V1.2 需求文档](docs/requirements-v1.2.docx) 为功能基线。样式参考 [running_page](https://github.com/yihong0618/running_page)，主体独立实现，使用新代码替换仓库原有项目。

按本次交付要求不编写或运行测试；`npm run build` 只做 TypeScript 编译和生产打包。性能门槛和真机兼容性仍属于待验收目标，不把构建成功等同于功能验收通过。

## English quick start

Node.js 22.11+, `npm ci`, copy `.env.example` to `.env`, configure your own Strava application and Mapbox public token, then run `npm run geo`, `npm run sync -- --full`, `npm run build`, `npm start`. Open http://localhost:3001. All credentials, SQLite files, tokens and personal exports remain local and are ignored by Git. No public webhook endpoint is required. Strava must grant an active application access before real history can be imported.
