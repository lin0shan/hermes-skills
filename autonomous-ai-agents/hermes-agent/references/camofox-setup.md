# Camofox 浏览器后端配置

Camofox 是 Hermes 的本地反检测浏览器后端（基于 Firefox/Camoufox），网站看不出是自动化浏览器，避免验证码拦截。

## 配置步骤

### 1. 设置环境变量

在 `~/.hermes/.env` 中添加：

```
CAMOFOX_URL=http://localhost:9377
```

仅此一个环境变量。默认值就是 `http://localhost:9377`。

### 2. 安装 Camofox 服务器

```bash
cd ~/.hermes/hermes-agent
npm install @askjo/camofox-browser
```

### 3. 启动服务器

```bash
# 方式一（推荐）：npx 直接跑，首次自动下载 ~300MB Camoufox 引擎
npx @askjo/camofox-browser

# 方式二：Docker
docker run -p 9377:9377 -e CAMOFOX_PORT=9377 jo-inc/camofox-browser
```

### 4. 使配置生效

新开 Hermes 会话（`/reset`），browser 工具会自动检测 `CAMOFOX_URL` 并切换到 camofox 后端。

## 浏览器后端选择逻辑

Hermes 的 browser 工具按以下优先级选择后端：

1. `browser.cdp_url` — 手动指定 CDP URL
2. `CAMOFOX_URL` — Camofox 地址
3. 其他云浏览器（Browserbase / Firecrawl 等）
4. 本地 Chromium（通过 `agent-browser` npm 包）

## 相关源码位置

- 浏览器后端选择：`tools/browser_tool.py` → `_is_camofox_mode()`
- 配置提示：`hermes_cli/tools_config.py` → camofox 条目
- 安装脚本：`hermes_cli/tools_config.py` → `post_setup_key == "camofox"`
