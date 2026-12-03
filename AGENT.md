# Vidu 调试台 · Agent 接入协议

> 这一页是给 **AI Agent / 脚本 / MCP 客户端** 读的。人类用户的操作说明在 [README.md](README.md)。
> 调试台本身是一个本地网页工具；它额外暴露了一组本机 HTTP 接口，让 Agent 不打开浏览器也能调 Vidu。

- 版本：1.0
- 默认地址：`http://127.0.0.1:8931`
- 协议：HTTP + JSON（UTF-8）
- 鉴权：**Agent API 自身不需要**。调用 Vidu 时由服务端注入 `Authorization`。
- 边界：只监听 `127.0.0.1`，不是公网服务。不要尝试从其他机器访问。

---

## 1. 最短路径

```bash
# 0) 确认服务活着（端口可能顺延到 8932、8933…）
curl http://127.0.0.1:8931/api/health

# 1) 读能力清单，知道有哪些端点
curl http://127.0.0.1:8931/api/agent

# 2) 看有哪些接口、各自必填什么
curl http://127.0.0.1:8931/api/agent/endpoints

# 3) 给一套 Key（网页里已经配过的话可跳过）
curl -X POST http://127.0.0.1:8931/api/agent/configs \
  -H 'Content-Type: application/json' \
  -d '{"name":"默认","apiKey":"vda_xxxxxxxx"}'

# 4) 一句话生成视频并等结果
curl -X POST http://127.0.0.1:8931/api/agent/run \
  -H 'Content-Type: application/json' \
  -d '{"endpoint":"text2video","params":{"model":"viduq2","prompt":"窗台上的橘猫，镜头缓慢推近","duration":5,"resolution":"720p"}}'
```

第 4 步会阻塞到任务进入终态（默认 300 秒超时），返回 `creations[].url`。

---

## 2. 端点

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 存活检查，返回端点数量 |
| GET | `/api/agent` | 能力清单：端点表、调用顺序、可运行示例 |
| GET | `/api/agent/endpoints` | 接口目录：`id / group / name / method / path / required` |
| GET | `/api/agent/schema` | 完整 schema：每个接口的字段、类型、默认值、枚举、示例 |
| POST | `/api/agent/schema` | 页面启动时自动上送，一般不用手动调 |
| GET | `/api/agent/configs` | 列出服务端配置（Key 已脱敏） |
| POST | `/api/agent/configs` | 新增或更新：`{id?, name, apiKey, baseUrl, auth, note}` |
| DELETE | `/api/agent/configs?id=cfg_xxx` | 删除配置 |
| POST | `/api/agent/call` | 调用一次接口，立即返回 |
| POST | `/api/agent/task` | 查询任务；`wait:true` 时轮询到终态 |
| POST | `/api/agent/run` | **推荐**：创建 + 等待终态 |
| GET | `/api/agent/logs` | 最近 50 条调用，便于自检 |
| POST | `/api/assets/import` | 把结果 URL 下载进本机资产库（见第 5.1 节） |
| GET | `/api/assets` | 资产列表：`assets[] / stats / statsText` |
| POST | `/api/assets/meta` | 改资产：`{id, name?, tags?, favorite?}` |
| DELETE | `/api/assets?ids=as_a,as_b` | 删除资产并清理本地文件 |

> 资产相关的四个接口挂在 `/api/assets`，不在 `/api/agent` 下，但同源规则一致（本机进程可直接调用）。
>
> `schema.domains` 给的是调试台侧栏目录：`[{id, name, count, endpoints:[id], groups:[{name, endpoints:[id]}]}]`，共 6 个分类（视频生成 / 图像生成 / 音频生成 / 数字人 / 记忆库 / 账户与任务）；「数字人」的 `endpoints` 是平铺的实时会话创建 / 视频编辑 / 对口型 + 一个 `avatar-manager` 聚合页入口（前端页面，不在 `schema.endpoints` 里，底层对应 4 个 `avatar-asset-*` 接口），`groups` 是「实时会话 / 流式编辑」；「记忆库」的 `endpoints` 是 4 个 `memory-*`，`groups` 是「知识库」（7 个 `kb-*`）；其余分类接口直接在 `endpoints` 里。`schema.groups` 是旧字段（只含子分组名），新代码请按 `domains` 遍历。

---

## 3. 三种调用方式

### 3.1 `run`：创建并等待（生成类任务首选）

```json
{
  "endpoint": "text2video",
  "configId": "cfg_ab12cd34",
  "params": {
    "model": "viduq2",
    "prompt": "窗台上的橘猫，镜头缓慢推近",
    "duration": 5,
    "resolution": "720p"
  },
  "wait": true,
  "interval": 5,
  "timeout": 300
}
```

返回：

```json
{
  "ok": true,
  "taskId": "1234567890",
  "state": "success",
  "credits": 8,
  "polls": 5,
  "elapsedMs": 26410,
  "creations": [
    { "id": "…", "url": "https://…/result.mp4", "cover_url": "https://…/cover.jpg" }
  ],
  "created": { "status": 200, "taskId": "…", "request": { "…": "…" } },
  "result": { "state": "success", "creations": ["…"] }
}
```

- `wait` 默认 `true`；`interval` 默认 5 秒（限制 3–15）；`timeout` 默认 300 秒（限制 30–900）。
- `ok` 表示**任务是否 success**，不代表 HTTP 200。
- 只想先拿到 `task_id`：传 `"wait": false`。

### 3.2 `call`：只调用一次

同一套 body，去掉 `wait / interval / timeout`。适合：

- 查询类接口（`credits`、`task-detail`）
- 自己控制轮询节奏的长任务
- 调试参数（响应里带 `request.body`，可核对实际发出的请求体）

响应关键字段：

```json
{
  "ok": true,
  "status": 200,
  "statusText": "OK",
  "elapsedMs": 312,
  "json": { "task_id": "…", "state": "created", "credits": 8 },
  "taskId": "…",
  "request": { "method": "POST", "url": "https://api.vidu.cn/ent/v2/text2video", "body": { } }
}
```

### 3.3 `task`：单独轮询

```json
{ "taskId": "1234567890", "wait": true, "timeout": 300 }
```

不传 `wait` 时只查一次，返回 `state / progress / creations / errCode`。

---

## 4. 参数规则

- `params` 的键名就是 **Vidu 官方字段名**（`snake_case`），`endpoint` 只是本工具的接口 id。
- 取值优先级：`configId` > `apiKey`（临时）> 服务端第一套配置。
- 类型按 schema 自动规整，可以直接照抄官方文档的类型：
  - `number`：数字或数字字符串都可以
  - `bool`：`true` / `false`，不要传字符串 `"true"`
  - `json` / `jsonstr`：**可以直接传对象**，服务端会序列化成字符串（数字人的 `timeline` 就属于这类）
  - `images` 且 `single: true`（数字人 `image`）：传数组会自动取第一张，兼容视频接口写法
- 图片/音频入参支持三种形式：公网 URL、`data:image/png;base64,…`、`ssupload:?id=…`。
- 路径参数（如 `id`）会被拼进 URL，**不需要**再放进 `params` 之外的 query 里；重复传也只生效一次。
- schema 之外的字段会**原样透传**，方便试新参数；以 `__` 开头的键不会进 body（`__auth`、`__path` 是控制位）。
- **带点号的字段名**（`avatar.persona`、`knowledge_retrieval.enabled`、`pager.page`）两种写法都行：扁平传 `{"avatar.persona":"…"}`，或嵌套传 `{"avatar":{"persona":"…"}}`，服务端会合并成 `{"avatar":{"persona":"…"}}`。`in=query` 的点号字段仍按字面拼进 query（如 `pager.page=0`）。
- 实时接口的鉴权写法可以按次覆盖：`params.__auth` 取 `raw`（裸 Key，即 `Authorization: vda_xxx`）/ `bearer` / 留空（沿用配置的 Token）。
- 必填校验在本地完成，缺参数直接返回 `400`，不会打到 Vidu。

### 数字人设资产（`avatar-asset-*`）

实时版 / 组件版创建会话时可以直接引用形象资产 `id`，省掉每次传图。资产 90 天后自动删除。调试台侧栏的「人设管理」是一个聚合页面（`avatar-manager`，前端虚拟入口，不在 `schema.endpoints`），把这 4 个端点做成 4 个 Tab；Agent 调用仍用下面 4 个真实端点。

| 端点 id | 方法 / 路径 | 关键参数 |
| --- | --- | --- |
| `avatar-asset-create` | `POST /live/v1/avatars` | `image_uri`（1 张单人图，URL 或 Base64）、`name` 可选 |
| `avatar-asset-list` | `GET /live/v1/avatars` | query：`pager.page`、`pager.pagesz`（最大 100） |
| `avatar-asset-get` | `GET /live/v1/avatars/{id}` | 路径 `id` |
| `avatar-asset-del` | `DELETE /live/v1/avatars/{id}` | 路径 `id` |

`status`：`created(1)` / `processing(6)` / `success(11)` / `failed(12)`。

### 数字人（`s-avatar`）的四个坑

| 项 | 正确做法 |
| --- | --- |
| 路径 | `POST /ent/s_avatar/offline`（不是 `/ent/v2/*`） |
| `image` | **字符串**，不是数组；只支持单人图 |
| `timeline` | 序列化 JSON 字符串；传对象也行，服务端会转 |
| `watermark` | 默认**开启**，要关必须显式 `false` |
| 驱动 | `audio` 或 `text` 至少给一个；两个都给时以 `audio` 为准 |
| `model` | 必填，`vidu-s2` / `vidu-s1`；S3 内测选 `vidu-s3-avatar`（需白名单） |

```json
{
  "endpoint": "s-avatar",
  "params": {
    "model": "vidu-s2",
    "image": "https://example.com/portrait.png",
    "text": "大家好，欢迎来到直播间。",
    "voice": "female-shaonv",
    "watermark": false
  }
}
```

### 视频编辑（`s-editing`）

`POST /ent/s_editing/offline`，默认模型 `vidu-s2-editing`。源视频 + 场景切换列表，异步出成片。

```json
{
  "endpoint": "s-editing",
  "params": {
    "model": "vidu-s2-editing",
    "video": "https://example.com/source.mp4",
    "actions": [
      { "time_s": 0, "image_uri": "https://example.com/style.jpg", "editing_type": "style_transfer" },
      { "time_s": 6, "image_uri": "https://example.com/clothes.png", "editing_type": "virtual_tryon" }
    ],
    "resolution": "540p"
  }
}
```

- `actions` 传**数组**（类型 `json`，服务端不会序列化成字符串）；1–32 条，首条 `time_s` 必须 0 且严格递增，否则 400。
- `editing_type`：`style_transfer` / `virtual_tryon` / `subject_replacement` / `background_replacement`，不传按 `style_transfer`。
- 源视频必须 MP4 / H.264、短边 540p、24fps、≤1 GiB、≤30 分钟，不支持 base64。
- 计费 1 积分/秒，余额低于 45 不能发起；失败时 `err_code` 为 `OFFLINE_EDITING_*`。

### S3 实时（`s3-*`）

S3 是**实时**产品：HTTP 只负责建会话和查账单，真正的通话靠 WebSocket 信令 + RTC 音视频，Agent 侧只能做前半段。

| 端点 id | 方法 / 路径 | 关键参数 |
| --- | --- | --- |
| `s3-live-create` | `POST /live/s_avatar/realtime` | 标准版：`model=vidu-s3 / vidu-s2 / vidu-s1`、`resolution=540p / 720p / 1080p / 2k`、`avatar.persona`，形象二选一：`avatar.id` / `avatar.image_uri`（界面可从人设列表一键加载） |
| `s3-component-create` | `POST /live/s_avatar/component` | 组件版：`model=vidu-s3 / vidu-s2 / vidu-s1`、`resolution=540p / 720p / 1080p / 2k`、`persona`，形象二选一：`avatar_id` / `image_uri`（界面可从人设列表一键加载）；托管 RTC 用 `managed_rtc.provider`，自有房间用 `customer_rtc` |
| `s3-live-get` | `GET /live/v1/lives/{live_id}` | 路径 `live_id`；返回 `billed_seconds` / `credits_cost` |
| `s3-live-list` | `GET /live/v1/lives` | `pager.page`（从 0）、`pager.pagesz`（≤100） |
| `s3-live-recording` | `GET /live/v1/lives/{live_id}/recording` | 需创建时 `enable_recording=true`，结束后约 2 分钟可查，地址 24 小时有效 |
| `s3-stream-create` | `POST /live/v1/streams` | `model=vidu-s3`、`prompt`、`images`（≤2）、`enhance` |
| `s3-stream-recaption` | `POST /live/v1/streams/recaption` | `live_type=editing`、`model`、`prompt`；免费，但同账号同时只能 1 个（并发 429） |
| `voice-clone` / `voice-list` / `voice-del` | `/live/v1/voices*` | 音色与 `voice_model.provider` 绑定；899 积分/次 |
| `memory-create` / `memory-search` / `memory-list` / `memory-del` | `/live/v1/memories*` | 按 `user_id` 隔离；列表页码**从 1 开始** |
| `kb-*` | `/live/v1/knowledge-bases*` | 建库 → 加文档 → 建会话时 `knowledge_retrieval.{provider:"vidu",knowledge_base_id}` |

```json
{
  "endpoint": "s3-live-create",
  "params": {
    "model": "vidu-s3",
    "call_mode": "video",
    "avatar": { "persona": "你是一名测试助手，简短回答。", "image_uri": "https://example.com/p.png" },
    "enable_recording": true,
    "idle_timeout_seconds": 60
  }
}
```

返回里三样东西要一起交给客户端：`live.id`、**顶层** `client_secret`、顶层 `rtc`（`app_id / channel_id / user_id / token / provider`）。

- `client_secret` 只在顶层，不在 `live.client_secret`；它和 `rtc.token` 是两种凭证，不能互换。
- 建会话成功 ≠ 可交互：还要 WS 发 `type=1 conn_init`，收到 `type=2` 且 `success=true`，再用 RTC 入会。
- 挂断发 `type=5`，然后靠 `s3-live-get` 查到 `status=ended` 才算结束；`billed_seconds` / `credits_cost` 就在这个接口里。
- 计费每秒 1 积分，余额 < 45 不能发起。
- Editing 的 `model` 必须显式 `vidu-s3`，漏填会退回 S2 并直接拒收 S3 参数。

组件版由 Agent / 接入方自己完成 ASR + LLM + TTS：建会话后 WS 地址是 `/live/v1/external-lives/{live_id}/stream?conn_id=…&client_secret=…`，同样先发 `type=1 conn_init` 等 `type=2 success=true`；随后把 TTS 结果转成**裸 PCM s16le / 24kHz / mono** 二进制帧（20ms=960 字节）上送，并发 `type=10 text_msg` 回复文本。RTC 凭证在 `managed_rtc`（托管）或 `customer_rtc`（自有），不在 `rtc`。

WS 与 RTC 本工具不做（没有请求/响应形态）；需要时参考 README 4.5.1 的对照表，或让网页端在建会话后复制会话卡片里的 WS 地址、`conn_init`、`call_hangup`。两版都按 1 积分/秒计费，余额 < 45 不能发起。

### 未做表单的接口

组件版已有正式端点 `s3-component-create`；动作库 `/live/v1/action-libraries`（8 个）和会话中的 WS 指令没有表单，可以用自定义路径兜底：

```bash
curl -X POST http://127.0.0.1:8931/api/agent/call \
  -H 'Content-Type: application/json' \
  -d '{"endpoint":"s3-component-create","params":{"model":"vidu-s3","image_uri":"https://…","persona":"…","managed_rtc":{"provider":"artc"}}}'
```

---

## 5. 任务与轮询

- 生成类接口是异步的：创建返回 `task_id`，再查 `GET /ent/v2/tasks/{id}/creations`。
- `state`：`created` / `queueing` / `processing` 是中间态；`success` / `failed` 是终态。
- 建议 3–5 秒一次，逐步退避；高频空转会触发 `429 TooManyRequests`。
- 数字人 `progress` 可能长期停在 99，不要拿它判断卡死，看 `state`。
- 结果 URL **24 小时**过期（主站文档标注 1 小时），拿到就下载或转存。
- 错峰任务（`off_peak: true`）最长 48 小时出片，不要用 300 秒超时去等。

### 5.1 结果入库（强烈建议）

Agent 通常跑完就把 URL 返回给用户，但链接一小时后失效。多调一次 `/api/assets/import`，文件就落到 `data/assets/` 了：

```bash
curl -X POST http://127.0.0.1:8931/api/assets/import \
  -H 'Content-Type: application/json' \
  -d '{
    "items": [{
      "url": "https://…/result.mp4",
      "coverUrl": "https://…/cover.jpg",
      "type": "video",
      "endpoint": "text2video",
      "endpointName": "文生视频",
      "model": "viduq2",
      "taskId": "…",
      "credits": 8,
      "prompt": "窗台上的橘猫",
      "tags": ["demo"]
    }]
  }'
```

返回 `{ok, added[], skipped[], errors[], stats}`：

- `added` 是入库记录，含 `id`（`as_xxx`）与 `file`（本地文件名）
- `skipped` 表示同 `sourceUrl` 已存在，不会重复下载
- `errors[].error` 说明失败原因，常见是「链接已过期」或「文件超过上限」

`type` 可以省略，服务端会按 `Content-Type` 与扩展名判断；但视频建议带上 `coverUrl`，否则资产库里没有缩略图。单文件上限默认 300 MB（`ASSET_MAX_MB`）。

入库后可直接给用户本地地址：`http://127.0.0.1:8931/media/<file>`（支持 Range，可拖动播放）。

---

## 6. 错误处理

两层错误要分开看：

**HTTP 层**（本工具返回）：`400` 参数问题、`404` 配置/接口不存在、`409` schema 未同步。

**Vidu 业务层**（`status` 字段）：`401 Unauthorized` 鉴权失败、`400 FieldLacking` 缺字段、`400 CreditInsufficient` 积分不足、`400 TaskPromptPolicyViolation` 提示词风控、`429 TooManyRequests` 过频、`500 InternalServiceFailure` 服务端错误。

```json
{ "ok": false, "status": 400, "json": { "code": 400, "reason": "FieldLacking", "message": "…" } }
```

处理原则：

1. `4xx` 不要盲目重试，先看 `reason` / `errCode` 修正参数。
2. `429` 退避后重试；`5xx` 可以重试 1–2 次。
3. 鉴权类问题先 `GET /api/agent/configs` 确认 Key 存在，再考虑形状是否合法。

> 注意：Vidu 网关对**形状不合法**的 Key（例如 `sk-…`、UUID）会直接返回 `403` 且 body 为空；正常但无效的 Key（`vda_…`）返回 `401` + JSON。两种都属于鉴权问题。

---

## 7. 配置

- 服务端配置存在 `agent/configs.json`，Key 明文（仅当前用户可读），响应里一律脱敏。
- 网页里配的 Key **不会**自动同步过来，需要用户在「使用说明 → Agent 接入」点一次「把当前配置同步给 Agent」。
- `configId` 省略时用第一套配置；也可以每次传 `apiKey` 做临时调用（不落盘）。

---

## 8. 安全边界

- 服务只绑定 `127.0.0.1`，不要试图暴露到公网或容器外。
- 所有接口校验 `Origin`：同源页面或**无 Origin** 的本机进程（curl / Agent / SDK）才放行；`file://` 打开的页面会被拒。
- 代理只放行 `api.vidu.cn` / `api.vidu.com` / `platform.vidu.cn` / `platform.vidu.com`，不能当通用跳板。
- `agent/configs.json`、`agent/schema.json` 不要提交到公开仓库。

---

## 9. 自检清单

Agent 在长任务开始前，建议按顺序确认：

1. `GET /api/health` → `ok: true`，`endpoints > 0`
2. `GET /api/agent/endpoints` → 目标 `id` 存在
3. `GET /api/agent/configs` → 至少一套配置，或本次带 `apiKey`
4. 生成类接口先跑一次 `credits`，确认积分够
5. 长任务用 `run`，不要自己写死 `sleep`

> `credits` 只返回余额与资源包余量（字段名 `remaining_credits`，官方示例里也写作 `remains`），没有消费流水接口；要知道某段时间一共扣了多少，只能按 `task_id` 逐个取详情里的 `credits` 字段自行累加——所以 `run` 的响应里请把 `taskId` 存下来。

---

## 10. 相关文档

- 接口与模型梳理：[README.md](README.md)
- 官方文档：<https://platform.vidu.cn/docs/overview/introduction>
- 数字人文档：<https://platform.vidu.cn/vidu-stream/doc>
- 错误码：<https://platform.vidu.cn/docs/overview/error-code>
