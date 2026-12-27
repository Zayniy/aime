# AIME Cloudflare Worker 中转

给不允许网页直接调用的 OpenAI 兼容中转站用。它解决浏览器跨域（CORS）问题，**不保存 API Key、不保存聊天内容、不写日志**。

## 原理

```text
AIME 网页 → 你的 Cloudflare Worker → 第三方中转站 → 模型
```

用户仍然用自己的 API Key。Key 由浏览器发给 Worker，Worker 转发给上游，不会写进 Worker 源码、环境变量或存储。

## 一次性部署

1. 打开 <https://dash.cloudflare.com/> 注册或登录。
2. 左侧进入 **Workers 和 Pages / Workers & Pages** → **创建 / Create** → **创建 Worker**。
3. 名字可以叫 `aime-relay`，创建后进入在线编辑器。
4. 把 `worker.js` 的全部内容粘贴进去，点 **部署 / Deploy**。
5. 部署后得到一个网址，例如：

   ```text
   https://aime-relay.你的子域.workers.dev
   ```

6. 浏览器打开 `https://aime-relay.你的子域.workers.dev/health`，看到 `{"ok":true,...}` 就可以了。

也可以使用命令行（需要 Node.js）：

```powershell
cd "D:\Zayniy.设定\AIME\relay-worker"
npx wrangler login
npx wrangler deploy
```

## 在 AIME 里配置

设置 → AI 通道 → 新建 AI 配置：

| 字段 | 填什么 |
|---|---|
| 配置名称 | 例如：启明星（第三方中转） |
| 常用服务商 | 自定义 |
| API 地址 | `https://aime-relay.你的子域.workers.dev/api.aisj.ai/v1/chat/completions` |
| API Key | 你在启明星申请的 Key |
| 模型名 | 启明星模型列表里的准确模型 ID |

然后点「测试连接」「保存 AI 通道」。

### URL 的规则

Worker 地址后面的**第一段是上游域名**：

```text
https://<Worker>/<上游中转站域名>/v1/chat/completions
```

启明星是：

```text
https://api.aisj.ai/v1/chat/completions
```

所以经过 Worker：

```text
https://aime-relay.你的子域.workers.dev/api.aisj.ai/v1/chat/completions
```

「从接口获取模型」也一样，它会自动去请求：

```text
https://aime-relay.你的子域.workers.dev/api.aisj.ai/v1/models
```

## 接其他中转站

默认只允许 `api.aisj.ai`，不是只能启明星。

在 Cloudflare 的 Worker → **设置 / Settings** → **变量和机密 / Variables and Secrets** → 添加纯文本变量：

```text
ALLOWED_HOSTS = api.aisj.ai,api.你另一家的域名.com
```

允许域名只写主机名，不带 `https://`，不要有路径。

添加后重新部署（或保存变量）即可。然后在 AIME 里的 API 地址使用：

```text
https://<Worker>/api.你另一家的域名.com/v1/chat/completions
```

如果另一家不是 `/v1/chat/completions`，按它给的原始路径填在域名后面即可。它必须兼容 OpenAI 的 `chat/completions` 请求和返回格式。

## 常见错误

| 返回 | 意思 |
|---|---|
| `401` / `403` JSON 来自上游 | Worker 已通，Key 不对或余额不足 |
| `HOST_NOT_ALLOWED` | 域名没加进 `ALLOWED_HOSTS` |
| `ORIGIN_NOT_ALLOWED` | 网站来源不在允许范围；默认只允许 `https://zayniy.github.io` 和本机测试端口 |
| `UPSTREAM_UNREACHABLE` | Worker 连不上上游，检查域名或换网络 |
| 浏览器仍显示 CORS | 确认 AIME 的 API 地址填的是 Worker 地址，不是上游原始地址 |

## 免费范围

Cloudflare Workers Free 目前为每天 100,000 次 Worker 请求。这个数字计的是入口请求，不是 token；一次普通 AI 回复通常是一次 Worker 请求，若同时触发记忆整理等 AI 调用则各算一次，浏览器首次跨域预检可能也会多算一次。免费额度与规则以 Cloudflare 官方为准。

这个 Worker **不含公共 Key**。它只适合「用户自己带中转站 Key」。如果要做全站共享额度的游客体验，需要另做限流与计费保护，不要把公共 Key 放进这份 BYOK Worker。
