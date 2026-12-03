<div align="center">

# Vidu API Panel

跑在自己电脑上的 **Vidu 开放平台调试台** —— 42 个接口、零第三方依赖、单文件 Python 后端

[![endpoints](https://img.shields.io/badge/endpoints-42-3b82f6?style=flat-square)](#覆盖范围)
[![python](https://img.shields.io/badge/python-3.8%2B-3776ab?style=flat-square&logo=python&logoColor=white)](#快速开始)
[![dependencies](https://img.shields.io/badge/dependencies-0-16a34a?style=flat-square)](#技术选型)
[![license](https://img.shields.io/badge/license-MIT-111111?style=flat-square)](LICENSE)

<img src="docs/overview.png" alt="界面总览" width="100%" />

</div>

## 这是什么

Vidu（生数科技）开放平台的官方调试台是网页版：能发请求、能看返回，但拿不到完整请求体、没有历史记录、生成结果链接 1 小时就过期，离线或内网环境更是完全用不了。

这个项目把它整个搬到本机，做成一个可以自己改、自己扩的调试面板：

- **后端一个文件**：`server.py`，只用 Python 标准库，负责转发请求（绕开浏览器 CORS）、把生成资产下载到本机、给本机 Agent 提供 JSON API；
- **前端不用构建**：`public/` 下就是原生 JS + CSS，42 个接口的表单全部由 schema 驱动生成，改完刷新即可，没有 `npm install`；
- **数据都留在本地**：API Key 存在浏览器 `localStorage`，下载的视频 / 图片 / 音频存在项目目录的 `data/`，仓库里没有任何密钥。

> 本页所有截图均使用演示 Key（`vda_demo_…`）与模拟返回生成，不含真实凭据；`data/` 与 `agent/configs.json` 也已加入 `.gitignore`，不会被提交。

## 能做什么

| 能力 | 说明 |
| --- | --- |
| **42 个接口开箱可用** | 视频生成 8 · 图像生成 1 · 音频生成 5 · 数字人 14 · 记忆库 11 · 账户与任务 3，含 S2 数字人、S3 标准版 / 组件版实时会话、流式编辑、长期记忆与知识库 |
| **表单自动生成** | 字段名、必填、枚举、取值范围都从接口定义推出来；模型下拉按族分组，选中后实时显示支持的时长与分辨率 |
| **异步任务自动轮询** | 识别 `task_id` 后每 5 秒查一次，`created → queueing → processing → success` 实时刷新，成品视频直接内嵌播放 |
| **生成资产本地化** | 结果链接会过期，所以把文件真的下载到本机：按视频 / 图片 / 音频分类、可打标签、可搜索、视频支持拖动播放（服务端 `Range`） |
| **完整请求可见** | 响应 / 请求 / 历史三视图，请求页能一键复制 cURL，也能看最终 Headers 与 Body |
| **顺手给 AI Agent 用** | 同进程自带 `/api/agent`：Agent 能自己查接口清单、传 Key、发请求、等结果，全程不用点界面 |
| **多套配置 + 深浅主题** | 顶栏齿轮里管理国内 / 海外、不同 Key 的配置；同一面板切深色 / 浅色 |

<p align="center">
  <img src="docs/s2.png" alt="数字人接口" width="49%" />
  <img src="docs/assets.png" alt="资产库" width="49%" />
</p>

## 快速开始

```bash
git clone https://github.com/docomola/vidu-api-panel.git
cd vidu-api-panel

# Windows：双击 start.bat，或
python server.py

# macOS / Linux
python3 server.py
```

浏览器打开 **http://127.0.0.1:8931**（端口被占用时会自动顺延到 8932…）。

服务只监听 `127.0.0.1`，不对外暴露。代理只放行 `api.vidu.cn` / `api.vidu.com`。

首次使用：点右上角**齿轮（设置）**→「新增配置」填入 API Key（未配置时齿轮上有个黄点）→ 选择接口 → 填参数 → 发送请求（`Ctrl + Enter`）。深色 / 浅色主题也在同一个设置面板里切换。

不想点界面？同一进程还带了 Agent 接口：`http://127.0.0.1:8931/api/agent`，见 [AI Agent 接入](#ai-agent-接入)。

## 技术选型

为什么不用框架、不留依赖：

- **后端**：`http.server` + `urllib.request`，没有 Flask / FastAPI，也没有 `requirements.txt`。`git clone` 完直接 `python server.py`，Python 3.8+ 即可（无第三方包）。
- **前端**：不引 React / Vue，不用打包工具。`public/app.js` 里就是接口定义 + 表单生成 + 请求发送，双击就能改。
- **单进程单端口**：不写注册表、不起后台服务、不改系统配置，关掉终端就结束。

想加接口：在 `app.js` 顶部的 `ENDPOINTS` 数组追加一项（`path`、`method`、`fields`），表单、请求体、接口速查和 Agent 的 schema 都会自动跟上。

---

## 使用说明

页面右上角「使用说明」把三类信息收在一处，三个页签：

| 页签 | 内容 |
| --- | --- |
| 快速上手 | 配置 Key → 选接口 → 填参数 → 发送 → 看结果 → 等任务 → 存资产，七步 + 资产库说明 + 三个容易踩的坑 |
| 接口速查 | 42 个接口按组列出，点一行直接切过去，表单自动重建 |
| Agent 接入 | 本机 Agent API 状态、三步 curl、可复制的接入 Prompt、同步/删除 Key、端点表 |

下面的功能说明对应「接口调试」页本身。

---

## 功能

**多套 API 配置**
- 入口在顶栏右上角的齿轮按钮（`设置`）：下拉面板里新增 / 编辑 / 删除配置，点击任意一项即切换当前生效配置；未配置时齿轮上带一个黄点
- 同一面板下半部分是**外观**：深色 / 浅色分段切换，选中即生效并记在 `localStorage`
- 可配置名称、API Key、Base URL（国内 / 海外）、鉴权方式（`Token` / `Bearer` / 不发送）、备注
- Key 在界面上默认脱敏显示，配置列表与请求预览中只展示前后几位
- 当前选中的配置、草稿参数、请求历史、主题偏好全部持久化在 `localStorage`

**接口选择与参数表单**
- 42 个接口，侧栏按业务线分 6 组（一级可折叠，折叠状态记在 `localStorage`）：
  - **视频生成** 8、**图像生成** 1、**音频生成** 5、**数字人** 14、**记忆库** 11、**账户与任务** 3
  - 音频生成把音色资产一起收进来：文生音频、可控文生音效 + 克隆音色、音色列表、删除音色
  - 数字人把**实时会话 · 标准版 / 组件版**与视频编辑、对口型平铺在顶部，外加一个「人设管理」入口——点进去是一个独立页面，把创建 / 列表 / 查询 / 删除 4 个人设接口整合在 4 个 Tab 里
  - 原「实时互动」的实时会话与流式编辑并入数字人，作为二级分组排在下面：「实时会话」（查询会话与账单 / 会话历史 / 录播查询）、「流式编辑」（创建编辑会话 / 提示词增强）
  - 记忆库栏目下平铺 4 个长期记忆接口，再用二级分组「知识库」收拢库与文档的增删查（7 个），两者都是会话的上下文来源，放一起便于对照
- **人设管理页**：一个侧栏入口打开独立页面，顶部 4 个 Tab（人设列表 / 创建人设 / 查询人设 / 删除人设，带 HTTP 方法徽章）。列表按卡片展示形象、名称、状态与查询/复制 ID/删除操作，支持分页；创建页支持本地图片转 Base64 或填 URL；查询按 ID 看详情、删除带二次确认。四次操作都走真实的 `/live/v1/avatars` 接口，响应与历史复用下方结果区
- 层级只用**字号 + 缩进**表达、不放图标：一级 15px 加粗、分组 13.5px 灰色标签（后跟条数）、接口 12px；刷新后自动展开当前接口所在的分类
- 「数字人」栏目把**实时会话 · 标准版 / 组件版**放在顶部，离线 S2 数字人入口已收起，避免与下面的人设资产重复
- 选中「实时会话 · 标准版 / 组件版」时，表单顶部会出现**实时预览台**：左侧形象画面可在 **9:16 竖屏 / 16:9 横屏**之间切换（填入形象图片即实时显示，支持全屏）、模型/分辨率/音色标签、开始通话与关闭画面按钮；右侧对话面板可切换「对话 / 朗读 / 动作 / 纯对话」并本地模拟收发消息。预览按表单参数联动，仅在本地模拟、不发起真实会话也不会消耗积分
- 表单按接口定义自动生成，标注字段名、是否必填、取值范围与官方限制说明；所有固定取值的选项统一用**下拉菜单**，不再平铺胶囊，参数更集中
- 实时会话表单提供**「从人设列表选择」**：点「加载列表」拉取账号已创建的人设，选中后自动填入形象 ID（并清空冲突的形象图片），省去手记 ID
- 知识库 7 个接口顶部有**「怎么用」四步流程条**：新建知识库 → 添加文档 → 会话开启检索 → 对话自动召回，底部可直接跳转到「实时会话 · 标准版」启用检索
- 模型下拉按族分组（Vidu Q4 / Q3 / Q2 / Q1 / 2.x / Audio / S），共 13 个模型 ID，选中后实时显示该模型支持的时长与分辨率；需要文档外的 id 时选「自定义模型 ID…」直接填
- 比例、分辨率、水印位置同样是下拉菜单；布尔字段支持 `不传 / true / false` 三态（不传即使用服务端默认值，请求体更干净）
- 图片字段是一个虚线投放区：点击选本地文件、直接把文件拖进来，或手动填图片 URL；本地文件自动转 Base64（接口接受 `data:image/...;base64,`）
- 提示词带字数统计（上限随接口变化）；`voice_id`、`wm_position` 等联动字段按条件显示
- 数字人接口支持「音频驱动 / 文本驱动」切换，音频可填 URL 或选本地文件转 Base64 并直接试听

![图片上传](docs/upload.png)

**请求与响应**
- 发送前校验必填项与 JSON 格式，缺参数直接提示
- 三个视图：响应（状态码 / 耗时 / 体积 / 响应头 / 高亮 JSON）、请求（URL / Headers / Body / cURL，可一键复制）、历史（最近 30 次，点击回看）
- 异步任务自动识别 `task_id`，每 5 秒轮询 `/ent/v2/tasks/{id}/creations`，实时显示 `created → queueing → processing → success/failed`，完成后直接内嵌播放视频、显示封面与带水印版本
- 内置错误码中文释义（`FieldLacking`、`CreditInsufficient`、`TooManyRequests` 等）
- 一键复制响应、下载响应 JSON；支持取消任务、手动查看任务详情

![任务结果](docs/response.png)

**资产库**

生成结果的链接只有 1 小时有效期，光存 URL 没意义，所以资产库是**把文件真的下载到本机**：

- 结果卡片下方「存为资产」一键落盘；勾选「任务完成后自动存」则轮询到 `success` 时自动入库（按原始链接去重，重复点不会存两份）
- 顶栏「资产库」进入：按**视频 / 图片 / 音频**自动分类（服务端按 `Content-Type` 判，不认后缀），另有「收藏」筛选
- 三种分类维度叠加使用：类型分段 + 来源接口下拉 + 标签下拉，再加一个搜名称 / 提示词 / 标签 / 任务 ID 的搜索框
- 排序：最新 / 最旧 / 体积最大 / 名称；卡片角标显示格式与体积
- 点卡片打开详情：左边原尺寸预览（视频可拖动播放，靠服务端 `Range` 支持），右边改名、加标签、收藏、看元信息（来源接口 / 模型 / 任务 ID / 消耗积分 / 生成时间 / 文件名）
- 多选后可批量收藏、加标签、下载、删除；删除会连同本地文件一起清掉
- 「从链接导入」：把旧结果的地址粘进来（一行一个），服务端直接抓取落盘，可顺带打标签
- 存储位置：文件在 `data/assets/`，索引在 `data/assets.json`，跟着项目目录走，重装页面不影响

<p>
  <img src="docs/assets.png" alt="资产库" width="880" />
</p>

**界面**
- 视觉对齐开放平台体验台：近黑底、大圆角输入卡片、胶囊控件、顶栏胶囊导航；暗色为默认（右上角可切浅色）
- 单列居中排版：接口标题 → 参数卡片（提示词在最上，参数两列）→ 结果卡片；窄屏自动收成单列
- 发送后结果卡片自动滚入视野

---

## 移动端适配

手机浏览器直接打开同一个地址即可，不用装 App，也不用单独改端口。

<p>
  <img src="docs/mobile.png" alt="手机端主界面" width="300" />
  <img src="docs/mobile-drawer.png" alt="手机端抽屉" width="300" />
</p>

- **≤ 760px 自动切换**：侧栏变成左侧抽屉，点顶栏左上角汉堡按钮打开；选中接口后自动收起，遮罩 / 关闭按钮 / `Esc` 都能关
- 顶部只保留品牌、「资产库」、「使用说明」与右上角设置（齿轮，含主题切换），其余导航收起；接口标题、参数卡片按单列排布
- **发送栏吸底**：表单再长，提交按钮也固定在该可视区底部，不用滚回卡片下方
- 结果区的 JSON 改为软换行，避免手机上一行 URL 撑出横向滚动条
- 触屏目标放大到 38–40px；配置弹窗改用 `calc(100vw - 22px)` 宽度
- 适配 iPhone 安全区（`env(safe-area-inset-*)`）与 `100dvh`（避免移动浏览器地址栏收起时高度跳动）
- iOS 上输入框字号强制 16px，避免聚焦时页面被自动放大
- 切换接口后自动回到卡片顶部

---

## AI Agent 接入

调试台预留了一组**本机 HTTP 接口**：Agent、脚本、MCP 客户端不打开浏览器也能跑完整链路——读接口目录 → 建任务 → 等结果。

- 入口：`http://127.0.0.1:8931/api/agent`（返回自描述的能力清单）
- 协议全文：[AGENT.md](AGENT.md)（也可以直接 `GET /AGENT.md`）
- 只需 Python 标准库，没有额外依赖

### 能力

| 方法 | 端点 | 用途 |
| --- | --- | --- |
| GET | `/api/agent` | 能力清单：端点表、调用顺序、可运行示例 |
| GET | `/api/agent/endpoints` | 接口目录（id / 分组 / 路径 / 必填项） |
| GET | `/api/agent/schema` | 完整字段 schema（页面启动时自动上送） |
| GET / POST / DELETE | `/api/agent/configs` | 配置的查、增改、删（Key 返回时脱敏） |
| POST | `/api/agent/call` | 调用一次接口，立即返回 |
| POST | `/api/agent/task` | 查询任务，可选阻塞到终态 |
| POST | `/api/agent/run` | **推荐**：创建 + 等待，直接给结果 URL |
| GET | `/api/agent/logs` | 最近 50 条调用记录 |
| POST | `/api/assets/import` | 把生成结果下载进本机资产库（Agent 也能用，避免链接过期） |
| GET | `/api/assets` | 资产列表 + 视频/图片/音频统计 |
| POST | `/api/assets/meta` | 改资产名称 / 标签 / 收藏 |
| DELETE | `/api/assets?ids=as_a,as_b` | 删除资产（连同本地文件） |

### 三步跑通

```bash
# 1. 看有哪些接口、各自缺什么
curl http://127.0.0.1:8931/api/agent/endpoints

# 2. 给 Agent 一套 Key（网页已配过可在面板里点「同步当前配置」）
curl -X POST http://127.0.0.1:8931/api/agent/configs \
  -H 'Content-Type: application/json' \
  -d '{"name":"默认","apiKey":"vda_xxxxxxxx"}'

# 3. 创建并等待结果
curl -X POST http://127.0.0.1:8931/api/agent/run \
  -H 'Content-Type: application/json' \
  -d '{"endpoint":"text2video","params":{"model":"viduq2","prompt":"窗台上的橘猫","duration":5}}'
```

第三步返回 `state`、`credits`、`polls` 与 `creations[].url`，不需要自己写轮询。

拿到结果后建议立刻入库，否则链接 1 小时就失效：

```bash
curl -X POST http://127.0.0.1:8931/api/assets/import \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"url":"https://…/result.mp4","coverUrl":"https://…/cover.jpg","type":"video","endpoint":"text2video","model":"viduq2","taskId":"…","credits":8,"tags":["宣传片"]}]}'
```

服务端会把文件下载到 `data/assets/`，返回 `added`（入库记录）、`skipped`（同链接已存在）、`errors`（下载失败及原因）。

### 为 Agent 做的三处适配

Agent 最容易在 Vidu 的参数形态上出错，这三条在服务端已经抹平：

1. **数字人的 `image` 是字符串**，视频接口是 `images[]`。传数组给数字人时自动取第一张，两种写法都能跑。
2. **`timeline` 要求序列化 JSON 字符串**，直接传对象会自动 `JSON.stringify`。
3. **`audio` / `text` 二选一**的必填规则，本地按「至少填一个」校验，不会等到 Vidu 报 `FieldLacking`。

其余字段名与官方 `snake_case` 一致，schema 里没有的字段原样透传，方便试新参数。

### 与网页的关系

- 网页里的配置存在浏览器 `localStorage`，**不会自动**给 Agent；在「使用说明 → Agent 接入」点「把当前配置同步给 Agent」才会写到 `agent/configs.json`。
- 网页启动时会把当前接口定义推给服务端（`POST /api/agent/schema`），所以改过 `app.js` 的接口后刷新一次页面，Agent 拿到的 schema 就是最新的。
- 没打开过页面时，服务端回退到 `public/agent-schema.json` 快照，开箱可用。

### 安全边界

- 只绑定 `127.0.0.1`，不接受远程连接。
- 所有接口校验 `Origin`：同源页面、或无 `Origin` 的本机进程（curl / SDK）放行；`file://` 页面和跨站脚本会被拒。
- 转发仍是域名白名单，只放行 Vidu 官方域名。
- `agent/configs.json` 里是明文 Key（文件权限 600），别提交到公开仓库。

---

## 文档梳理（platform.vidu.cn）

### 1. 认证

所有请求在 Header 中携带 Token：

```
Authorization: Token {your api_key}
Content-Type: application/json
```

> 官方示例统一为 `Token` 前缀（非 `Bearer`）。Key 在控制台「工作台 / API Key」处获取。

### 2. 请求格式与基础流程

- Base URL：国内 `https://api.vidu.cn`，海外 `https://api.vidu.com`
- 全部为 JSON 请求体，字段使用 `snake_case`
- 生成类接口是**异步任务制**：

```
POST /ent/v2/{task-type}      → 返回 task_id
GET  /ent/v2/tasks/{id}/creations  → 轮询 state
state = success → creations[].url 下载（主站文档标注 1 小时；数字人文档标注 24 小时）
```

- `state` 取值：`created` / `queueing` / `processing`（中间态，继续轮询）、`success` / `failed`（终态）。失败原因见 `err_code`
- 轮询建议 3–5 秒起步并逐步退避，不要高频空转，否则可能触发 `TooManyRequests`
- 图片入参三种形式：公网 URL、Base64（需带 MIME 前缀，解码后 <10MB）、`ssupload:?id=`；图片 ≤50MB，比例需小于 1:4 / 4:1
- 可选 `callback_url`，任务状态变化时 Vidu 会 POST 回调，结构同查询接口

### 3. 主要接口

| 分类 | 接口 | 方法 / 路径 | 必填关键参数 |
| --- | --- | --- | --- |
| 视频生成 | 文生视频 | `POST /ent/v2/text2video` | `model` `prompt` |
| 视频生成 | 图生视频 | `POST /ent/v2/img2video` | `model` `images`（1 张首帧） |
| 视频生成 | 参考生视频 | `POST /ent/v2/reference2video` | `model` `images`（1–7 张）`prompt` |
| 视频生成 | 首尾帧 | `POST /ent/v2/start-end2video` | `model` `images`（2 张） |
| 视频生成 | 场景模板 | `POST /ent/v2/template2video` | `template` `images` |
| 视频生成 | 模板成片 | `POST /ent/v2/template-story` | `story` `images` |
| 视频生成 | 智能超清 | `POST /ent/v2/upscale-new` | `video_url` 或 `video_creation_id` |
| 视频生成 | 推荐提示词 | `POST /ent/v2/img2video-prompt-recommendation` | `images` `type[]` |
| 图像生成 | 参考生图 | `POST /ent/v2/reference2image` | `model=viduq1` `images` `prompt` |
| 音频生成 | 文生音频 | `POST /ent/v2/text2audio` | `model=audio1.0` `prompt` |
| 音频生成 | 可控文生音效 | `POST /ent/v2/timing2audio` | `model` `timing_prompts[].{from,to,prompt}` |
| 音频生成 | 克隆音色 | `POST /live/v1/voices/clone` | `audio_url` `voice` |
| 音频生成 | 音色列表 / 删除 | `GET /live/v1/voices`、`DELETE /live/v1/voices/{voice}` | — |
| 数字人 | 数字人 S2（非实时） | `POST /ent/s_avatar/offline` | `image` + `audio` / `text` |
| 数字人 | 视频编辑 S2（非实时） | `POST /ent/s_editing/offline` | `video` `actions[]` |
| 数字人 | 对口型 | `POST /ent/v2/lip-sync` | `video_url` + `audio_url` / `text` |
| 数字人 | 创建人设 | `POST /live/v1/avatars` | `image_uri`（1 张单人图） |
| 数字人 | 人设列表 | `GET /live/v1/avatars?pager.page=&pager.pagesz=` | —（实时会话表单里也可一键加载复用） |
| 数字人 | 查询人设 | `GET /live/v1/avatars/{id}` | 路径 `id` |
| 数字人 | 删除人设 | `DELETE /live/v1/avatars/{id}` | 路径 `id` |
| 数字人 · 实时会话 | 创建实时会话 | `POST /live/s_avatar/realtime` | `model=vidu-s3 / vidu-s2 / vidu-s1` `avatar.persona` + 形象（`avatar.id` 或 `avatar.image_uri`） |
| 数字人 · 实时会话 | 查询会话与账单 | `GET /live/v1/lives/{live_id}` | 路径 `live_id` |
| 数字人 · 实时会话 | 会话历史 | `GET /live/v1/lives?pager.page=&pager.pagesz=` | — |
| 数字人 · 实时会话 | 录播查询 | `GET /live/v1/lives/{live_id}/recording` | 路径 `live_id`（需创建时开录播） |
| 数字人 · 流式编辑 | 创建编辑会话 | `POST /live/v1/streams` | `model=vidu-s3` `prompt` |
| 数字人 · 流式编辑 | 提示词增强 | `POST /live/v1/streams/recaption` | `live_type=editing` `model` `prompt` |
| 记忆库 · 知识库 | 库 增 / 列 / 查 / 删 | `POST|GET /live/v1/knowledge-bases`、`GET|DELETE /live/v1/knowledge-bases/{kb_id}` | — |
| 记忆库 · 知识库 | 文档 增 / 列 / 删 | `POST|GET /live/v1/knowledge-bases/{kb_id}/documents`、`DELETE …/documents/{doc_id}` | `file_uri` |
| 记忆库 | 记忆 提取 / 搜索 / 列表 / 清空 | `POST /live/v1/memories`、`/search`、`/list`、`DELETE /live/v1/memories?user_id=` | `user_id`（+ `messages` / `query`） |
| 账户与任务 | 查询任务 | `GET /ent/v2/tasks/{id}/creations` | 路径 `id` |
| 账户与任务 | 取消任务 | `POST /ent/v2/tasks/{id}/cancel` | 路径 `id` |
| 账户与任务 | 查询积分 | `GET /ent/v2/credits?show_detail=` | — |

### 3.1 积分与任务：能查什么、不能查什么

官方只开放了「余额」和「单个任务」两类查询，**没有**流水/列表类接口：

| 想知道 | 接口 | 能拿到 |
| --- | --- | --- |
| 还剩多少积分 | `GET /ent/v2/credits?show_detail=true` | 按资源包类型（test / metered / concurrent）聚合的 `credit_remain`、并发上限与已用、排队数；`packages[]` 里每个包的总额、余量、有效期 |
| 这一单花了多少 | `GET /ent/v2/tasks/{id}/creations` | `credits` 字段即该任务实际扣减的积分（任务成功/失败后回来查最准） |
| 某天一共扣了多少 | ❌ 无接口 | 官方未提供消费流水 / 账单明细 / 任务列表，只能自己按 task_id 落库后汇总 |
| 历史任务列表 | ❌ 无接口 | 只能凭 `task_id` 逐个查询，不支持的 `/ent/v2/tasks` 列表路径会被网关拒绝 |

控制台已经把这两类结果做了结构化展示：查询积分时响应区顶部出现「账户积分」卡片（余额合计、各类型余量、资源包余量与到期倒计时，7 天内到期标黄），查询任务时任务卡上直接标「消耗积分：N」。积分卡片里的资源包明细在手机端会从表格折叠成条目式布局，不需要横向滚动。

需要注意的是：`credits` 接口的 schema 把字段写成 `remaining_credits`，官方示例又写成 `remains`，两个名字都见过；控制台两种都兼容，自己写代码时建议都取一下。

### 4. 模型清单

| 族 | 模型 ID | 时长 | 分辨率 |
| --- | --- | --- | --- |
| Vidu Q4 | `viduq4`（Q4 Preview） | 1–16s | 540p / 720p / 1080p |
| Vidu Q3 | `viduq3-pro`、`viduq3-turbo` | 1–16s | 540p / 720p / 1080p |
| Vidu Q2 | `viduq2`、`viduq2-pro`、`viduq2-turbo`、`viduq2-pro-fast` | 1–10s（pro-fast 720p 起） | 540p / 720p / 1080p |
| Vidu Q1 | `viduq1`、`viduq1-classic` | 固定 5s | 1080p |
| Vidu 2.x | `vidu2.0`、`vidu1.5` | 4s / 8s | 360p / 720p / 1080p（8s 仅 720p） |
| Audio | `audio1.0` | 2–10s | 音频 |
| Vidu S | `vidu-s2`、`vidu-s1` | 跟随素材 | 540p / 720p |

> 参考生图目前仅支持 `viduq1`；参考生视频在 `vidu2.0` / `vidu1.5` 下最多 3 张参考图。文档未列出的 id 可用「自定义模型 ID…」直接提交。

### 4.1 数字人 S2（独立文档站）

数字人不走 `/ent/v2/*`，而在 `platform.vidu.cn/vidu-stream/doc` 下单独成站，路径前缀为 `/ent/s_avatar/offline`：

| 项 | 说明 |
| --- | --- |
| 创建任务 | `POST /ent/s_avatar/offline` |
| 查询任务 | `GET /ent/v2/tasks/{task_id}/creations`（与视频接口共用） |
| 素材形式 | `image` / `audio` 都支持公网 URL、`data:...;base64,...`、`ssupload:?id=<素材ID>` 三种 |
| 驱动方式 | 传 `audio` 为音频驱动；只传 `text`（+`voice`）则先合成语音。两者都给时**以 audio 为准** |
| 角色图 | 仅支持**单人**图（全身 / 半身均可），PNG/JPG/WEBP，≤50MB；`image` 是**字符串**不是数组，这一点与视频接口的 `images[]` 不同 |
| 动作控制 | `timeline` 是**序列化后的 JSON 字符串**，形如 `{"actions":[{"text":"比个心","time_range":[2,10]}]}`；不传则系统按音频自动编排 |
| 水印 | 与视频接口相反：默认**开启**，只有显式传 `watermark=false` 才关；`wm_position` 取 `top_left/top_right/bottom_left/bottom_right` |
| 耗时 | 实测 40 秒～2 分钟，建议超时 5 分钟；`progress` 会长期停在 99，别拿它判断卡死 |
| 计费 | 1 积分/秒，按音频实际时长（文本模式按合成语音时长估算），失败自动退还 |

![数字人 S2](docs/s2.png)

实测踩到过 `400 CODEC · body unmarshal proto: invalid value for string field image` —— 这就是把 `image` 传成了数组，工具里已按字符串提交，可直接跑通到鉴权阶段。

### 4.2 Vidu Live 的四条产品线

`platform.vidu.cn/vidu-stream/doc` 是 Vidu S 的独立文档站，一套 Key 覆盖四种能力，实时性与集成深度不同：

| 产品 | 能力 | 输入 → 输出 | 接入形态 | 计费 |
| --- | --- | --- | --- | --- |
| Avatar 实时版 | 数字人与用户实时对话，可打断 | 数字人图 + 人设 + 用户音视频流 → 实时音视频流 | REST 建会话 + WebSocket 信令 + AliRTC | 1.5 积分/秒 |
| Avatar 组件版 | 自建语音链路，只补数字人渲染 | 数字人音频 + 动作文本 → 实时音视频流 | REST（带 `rtc_info`）+ WebSocket 上行 PCM | 1 积分/秒 |
| Avatar 非实时版 | 一张图 + 一段音频，异步出片 | 数字人图 + 音频/文本 → MP4 | 纯 HTTP 任务制 | 1 积分/秒 |
| Editing 版 | 流式改风格 / 换装 / 换主体 / 换背景 | 用户音视频流 + 参考图 → 实时音视频流 | REST 建流 + RTC + WebSocket `switch_prompt` | 1 积分/秒 |

本工具接了两个**非实时版**：Avatar（`/ent/s_avatar/offline`）与 Editing（`/ent/s_editing/offline`，见 4.4），以及 S3 实时版（Avatar 标准版与 Editing）的 **HTTP 部分**（见 4.5）。实时链路本体是 WebSocket 信令 + RTC 推流，没有「发一个请求看一个 JSON」的形态，硬塞进表单没有意义。

同一站点下还有两个配套接口：

- **数字人设资产** `POST/GET/DELETE /live/v1/avatars`（已接入）：先上传形象图换一个 `id`，实时版 / 组件版创建时直接引用，省掉每次传图。资产 90 天后自动删除；`status` 取 `created(1) / processing(6) / success(11) / failed(12)`。
- **音色列表** `platform.vidu.cn/vidu-stream/doc/voice-list`：按产品与 provider 查 `voice_type`。S3 的公版音色表很长，工具里只内置了常用中英文与 7 种方言；其他语种查表后手填，或直接用 `GET /live/v1/voices` 看本账号克隆出来的音色。

### 4.3 官方 MCP

文档「资源中心 → 附加工具」只放了一个入口 `platform.vidu.cn/docs/mcp-overview`（当前已 404）。本工具自带的本机 Agent API 覆盖了同类用途，见 [AI Agent 接入](#ai-agent-接入)。

### 4.4 视频编辑（Editing 非实时）

`POST /ent/s_editing/offline`，默认模型 `vidu-s2-editing`。给一段源视频和一组按时间排列的场景切换，异步出成片：

| 项 | 说明 |
| --- | --- |
| 源视频 `video` | MP4 / H.264，短边 540p、24fps，≤1 GiB、≤30 分钟；支持 http(s) 或 ssupload id，**不支持 base64** |
| 场景 `actions[]` | 1–32 条，`{time_s, image_uri, editing_type}`；首条 `time_s` 必须为 0，后续严格递增，否则 400 |
| `editing_type` | `style_transfer` 换风格 / `virtual_tryon` 试衣 / `subject_replacement` 换主体 / `background_replacement` 换背景；不传按 `style_transfer` |
| 生效时机 | `time_s` 是「发起切换」时刻，成片生效会晚 1–2 秒；超出成片时长的条目被忽略但不报错 |
| 输出 | `resolution` 可传 540P / 720P / 1080P / 2K，但文档示例回显固定 540p，先按 540p 测 |
| 水印 | 与视频接口相反：默认**开启**，`wm_position` 取 `top_left/top_right/bottom_left/bottom_right` |
| 计费 | 按源视频实际时长计费，1 积分/秒；余额低于 45 积分不能发起；创建时只预检，排队时预扣，失败自动退还 |
| 失败 | 源视频规格不符 / 素材不可下载 → 创建 200，轮询 `failed`，`err_code` 为 `OFFLINE_EDITING_*` |

### 4.5 Vidu S3 实时接入（有官方文档）

S3 分两条线：**S3-Avatar**（实时交互数字人）与 **S3-Editing**（对输入视频流实时换背景 / 换装 / 加特效）。现在拿到官方接入文档后，能力边界清楚了：

| 形态 | 形态说明 | 本工具 |
| --- | --- | --- |
| Avatar 标准版 | 服务端建会话 → WS 信令 → RTC 收发 | ✅ HTTP 部分已接（建会话 / 查账单 / 会话历史 / 录播） |
| Avatar 组件版 | `POST /live/s_avatar/component`，链路不同（见 4.5.1） | ✅ 已做表单（建会话 + 会话卡片） |
| Editing 实时 | `POST /live/v1/streams` → WS 推流 → RTC 收结果 | ✅ HTTP 部分已接（建会话 / 提示词增强） |
| 配套资产 | 音色、动作库、记忆、知识库 | 音色 / 记忆 / 知识库已接；动作库走路径覆盖 |

#### 一条实时会话的完整链路

```
POST /live/s_avatar/realtime           → live.id + client_secret + rtc
wss://{host}/live/ws/live/connect      → 发 type=1 conn_init
                                       → 收 type=2 conn_init_ack.success=true 才算就绪
RTC（artc/trtc/agora/volcengine）       → 用 rtc 凭证入会，发布麦克风、订阅数字人画面
type=5 call_hangup                     → 挂断，再查 GET /live/v1/lives/{id} 确认 ended
```

Editing 的差别：创建用 `POST /live/v1/streams`（`model` 必须显式写 `vidu-s3`，漏填会退回 S2 并拒收 S3 参数），WS 地址是 `wss://{host}/live/s_editing/realtime/{live_id}/stream`，会话中改效果发 `type=19`，结果看 `type=104`（`payload.msg.source=editing`），不再有旧的 `type=13/14`。

![S3 创建实时会话](docs/s3-live.png)

#### 4.5.1 标准版与组件版：怎么选

两版都支持 `vidu-s3` / `vidu-s2` / `vidu-s1`（默认 `vidu-s3`）、都按 1 积分/秒计费（余额 < 45 积分不能发起），区别只在「谁负责对话」：

| | 标准版 `POST /live/s_avatar/realtime` | 组件版 `POST /live/s_avatar/component` |
| --- | --- | --- |
| ASR / LLM / TTS | Vidu 平台负责 | **接入方自己负责** |
| 平台负责 | 渲染 + RTC 推流 + 对话 | 只把回复音频渲染成画面并 RTC 推流 |
| WS 地址 | `/live/ws/live/connect?live_id=…&conn_id=…&client_secret=…` | `/live/v1/external-lives/{live_id}/stream?conn_id=…&client_secret=…` |
| 初始化 | `type=1 conn_init` → `type=2` 且 `success=true` | 同左，但成功前不能发 PCM |
| 回复上送 | `type=99 text_msg` / `type=100 text_tts` | **裸 PCM s16le / 24kHz / mono 二进制帧** + `type=10 text_msg` |
| RTC 凭证 | 响应顶层 `rtc` | `managed_rtc`（托管）或 `customer_rtc`（自有） |
| 挂断 | `type=5` → 查 `status=ended` | `type=5` + `hangup_reason` → 查 `status=ended` |

规范流程（两版共用前两步）：

1. **建会话**：拿到 `live.id`、顶层 `client_secret` 和 RTC 凭证；`live.status=waiting` 只表示会话已创建。
2. **WS 初始化**：打开连接后第一帧发 `type=1 conn_init`；只有 `type=2` 的 `payload.conn_init_ack.success === true` 才算控制链路就绪。`NOT_READY` 可每 2–3 秒重发（上限 60 秒），`LIVE_ENDED` 需重建。
3. **媒体 / 业务**：标准版用响应 `rtc.provider` 对应的 SDK 入会、发麦克风、订阅数字人；组件版把 TTS 转成裸 PCM（20ms=960 字节）通过 WS 二进制帧发送，并用 `type=10` 发对应回复文本。
4. **结束**：发 `type=5`，再查 `GET /live/v1/lives/{live_id}` 直到 `status=ended`；监听 `type=6 force_hangup` 与 WS `close` / `error` 兜底。

调试台在两个接口的响应区会渲染会话卡片，直接给出拼好的 WS 地址、`conn_init` 与 `call_hangup` JSON（可一键复制），并有「查会话与账单」按钮带着 `live_id` 跳到查询接口。注意：`client_secret` 是 WS 鉴权凭证，`rtc.token` 是入会凭证，两者不能互换；不要把 API Key 下发给浏览器。


**为什么只做了 HTTP 这一段**：WS 信令 + RTC 推流没有「发一个请求看一个 JSON」的形态，塞进表单没意义。控制台在建会话成功后会在响应区渲染一张**会话卡片**，把拼好的 WS 地址直接给出（点一下复制），剩下的事交给你的客户端。

#### 三个容易踩的坑

- **鉴权写法不统一**：Avatar 文档写 `Authorization: Token vda_xxx`，Editing 文档写 `Authorization: vda_xxx`（不带前缀）。控制台默认按 Token 发送，401 时在「高级参数 → Authorization 写法」切到「裸 Key」。
- **`client_secret` 的位置**：只在创建响应的**顶层**，不在 `live.client_secret` 里；它和 `rtc.token` 是两种凭证，不能互换。
- **计费口径**：每秒 1 积分（1 积分 = 0.03125 元），余额 < 45 积分不能发起；计费从「WS 建联 + SIP 开始推流」同时满足起算，`conn_init_ack.success=true` 单独不能作为计费开始的依据。账单只能靠 `GET /live/v1/lives/{id}` 或「会话历史」查，没有按时间段的流水。

### 4.6 S3 的资产接口

| 资产 | 接口 | 说明 |
| --- | --- | --- |
| 形象 | `/live/v1/avatars` 增删查 | 侧栏「数字人 › 人设管理」聚合页的 4 个 Tab；创建后 `status=success` 才能当 `avatar.id` 用 |
| 音色 | `POST /live/v1/voices/clone`、`GET /live/v1/voices`、`DELETE /live/v1/voices/{voice}` | 音色与 `voice_model.provider` 绑定，跨供应商用会 400；899 积分/次，前 10 次免费 |
| 记忆 | `POST /live/v1/memories`、`/search`、`/list`、`DELETE /live/v1/memories?user_id=` | 按 `user_id` 隔离；列表页码**从 1 开始**，和其它资产接口的 `pager.page=0` 不同 |
| 知识库 | `/live/v1/knowledge-bases` 及其 `documents` 子资源 | 建库与「对话里启用检索」是两步，建会话只校验库存在，空库也能通过 |
| 动作库 | `/live/v1/action-libraries` 及其 `actions` 子资源 | 8 个接口，本工具未做表单；用「请求路径覆盖」或 Agent 的 `path` 直接调 |

### 5. 关键参数速查

| 参数 | 说明 |
| --- | --- |
| `model` | 见上表；文生视频支持 Q 系列与 `vidu1.5`，图生视频另支持 `viduq2-pro-fast` / `viduq1-classic` / `vidu2.0` |
| `duration` | 按模型而定：q3 系列 1–16s、q2 1–10s、q1 固定 5s、vidu2.0 为 4/8s |
| `resolution` | `540p` / `720p` / `1080p`（部分模型限 `360p`，或仅 `1080p`） |
| `aspect_ratio` | `16:9` `9:16` `1:1`，`4:3` `3:4` 仅 q2 |
| `movement_amplitude` | `auto` / `small` / `medium` / `large`，q2 起不生效 |
| `seed` | 0 或不传 = 随机 |
| `audio` / `voice_id` | 音视频直出开关；开启后 `voice_id` 才生效，且不支持错峰 |
| `off_peak` | 错峰模式，积分更低，48 小时内出片，可取消并返还 |
| `watermark` / `wm_position` / `wm_url` | 水印开关、位置（1 左上 / 2 右上 / 3 右下 / 4 左下，默认 3）、水印图 URL |
| `callback_url` | 状态回调地址，请求体同查询接口 |
| `payload` | 原样透传，便于对账 |

### 6. 常见错误码

`400 FieldLacking` 缺字段 · `400 FieldInvalid` 参数非法 · `400 ImageDownloadFailure` 图片下载失败 · `400 TaskPromptPolicyViolation` 提示词风控 · `400 CreditInsufficient` 积分不足 · `401 Unauthorized` 鉴权失败 · `404 TaskNotFound` 任务不存在 · `429 TooManyRequests` 请求过频 · `429 QuotaExceeded` 超并发 · `500 InternalServiceFailure` 服务端错误。

失败时状态条会给出状态码、耗时与响应体积，下方错误条再列出 `code`、`message` 与中文释义：

![错误示例](docs/error.png)

完整错误码见 [文档 · 问题排查](https://platform.vidu.cn/docs/overview/error-code)。

---

## 覆盖范围

对照 `docs.platform.vidu.cn/llms.txt` 的 15 个 API 页面 + Vidu Live 文档站逐条核对：

| 状态 | 内容 |
| --- | --- |
| ✅ 已覆盖 | 15 个 `/ent/v2/*` 接口（文生 / 图生 / 参考生 / 首尾帧 / 场景模板 / 模板成片 / 超清 / 对口型 / 文生音频 / 音效 / 推荐提示词 / 参考生图 / 查任务 / 取消任务 / 积分） |
| ✅ 已覆盖 | 非实时数字人 `POST /ent/s_avatar/offline`、非实时视频编辑 `POST /ent/s_editing/offline` |
| ✅ 已覆盖 | 数字人设资产 `/live/v1/avatars` 增删查（4 个接口） |
| ✅ 已覆盖 | 全部请求字段（逐个接口与 OpenAPI 定义做过自动比对，含 `payload` / `wm_*` / `meta_data` 等长尾可选参数） |
| ✅ 已覆盖 | 官方错误码表 30 条，全部有中文释义；数字人 `err_msg` 一并展示 |
| ✅ 已覆盖 | S3 实时（Avatar 标准版 / Editing）的 HTTP 部分：建会话、查询会话与账单、会话历史、录播、提示词增强（6 个接口） |
| ✅ 已覆盖 | S3 配套资产：音色（3）、长期记忆（4）、知识库与文档（7） |
| ⛔ 未接入 | 实时链路本体（WS 信令 `conn_init` / `call_hangup` / `type=19`、RTC 推流订阅）—— 不是「发请求看响应」的形态，只给出流程与会话卡片 |
| ⛔ 未接入 | 动作库 `/live/v1/action-libraries` 8 个接口 —— 未做表单，可用「请求路径覆盖」或 Agent 的 `path` 直接调 |
| ⚠️ 未实测 | 以上 S3 接口只用无效 Key 验证过路径与请求体（网关一律 403），真实返回需账号有 S3 权限后复核 |
| ⛔ 未接入 | 音色列表全量同步 —— 内置常用音色，其他语种查官方表后手填 |
| ⛔ 未接入 | `ssupload:?id=<素材ID>` 素材库上传 —— 该形态没有公开上传接口，只能拿到已有素材 ID 时填进 URL 字段 |
| ⚠️ 部分 | 回调：能传 `callback_url`，但本机没有公网入口，收不到 Vidu 的回调；只能靠轮询。需要接回调时可加一个 `/callback` 落盘接口再配内网穿透 |

## 目录结构

```
vidu-console/
├── server.py           # 本地服务：静态托管 + /api/proxy 转发 + /api/agent/* 接口
├── start.bat           # Windows 一键启动
├── AGENT.md            # 给 AI Agent 读的接入协议
├── README.md
├── agent/              # 运行时生成：配置与 schema
│   ├── configs.json    # Agent 使用的 API 配置（明文 Key，权限 600）
│   └── schema.json     # 页面同步上来的接口定义
├── data/               # 运行时生成：资产库
│   ├── assets/         # 下载下来的视频 / 图片 / 音频（文件名是 as_xxx）
│   └── assets.json     # 资产索引：名称、标签、来源、任务 ID、体积、时间
└── public/
    ├── index.html      # 页面骨架（含使用说明抽屉）
    ├── styles.css      # 主题与布局（暗色默认 + 浅色）
    ├── app.js          # 接口定义、表单生成、请求发送、轮询、历史、Agent 面板
    └── agent-schema.json  # schema 出厂快照（没开过页面时给 Agent 兜底）
```

展示截图放在 `docs/`。想新增接口：在 `app.js` 顶部的 `ENDPOINTS` 数组里追加一项即可（`path`、`method`、`fields`），表单、请求体、接口速查和 Agent 的 schema 都会自动跟上。

## 说明与注意事项

- **API Key 保存在浏览器 `localStorage`**，仅限本机使用。不要把本工具部署到公网，也不要在共享电脑上保存生产 Key。
- 代理层做了域名白名单，只放行 Vidu 官方域名，避免被当作任意跳板。
- 生成结果链接 24 小时过期（主站文档标注 1 小时），请及时下载或用资产库存到本机；错峰任务最长 48 小时出片。
- 资产库下载是服务端发起，只拦 `localhost` 与字面量内网 IP，不做 DNS 解析判断——开了代理 / fake-ip 的机器会把所有域名解析成 `198.18.x.x`，解析后再判断会把正常外链全部误杀。单文件上限默认 300 MB，`ASSET_MAX_MB` 可调。
- `show_detail` 等查询参数通过 `in: 'query'` 标记，会自动拼到 URL 上。
- 浏览器直连 `api.vidu.cn` 会被 CORS 拦截，因此必须通过 `server.py` 访问，不能直接双击 `index.html`。
- Agent 接口同样只在本机可用；`agent/configs.json` 存明文 Key，删除配置即从文件移除。
- 形状不合法（非 `vda_` 开头）的 Key 会被 Vidu 网关直接 `403` 且响应体为空；正常但无效的 Key 返回 `401` + JSON。两者都是鉴权问题，别误判成网络故障。
