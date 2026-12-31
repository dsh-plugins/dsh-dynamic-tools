# Dynamic tools

此插件按路由管理顶层工具声明，配合 DSH `0.4.1-alpha.1` 原生 `agent/pre-step`、`llm/stream`、`tools/pre-execute` 钩子运行，不注入 `globalThis.fetch` 补丁。

## 路由与策略

| 策略 | 动态定义的位置 | 加载后顶层 `tools` | 适用路由 |
| --- | --- | --- | --- |
| `responses` | 复用 DSH `0.4.1-alpha.1` 原生 `ToolHistory` 与协议投影 | 由宿主原生管理 | 显式配置的 Responses 路由 |
| `inline` | 所有当前准入工具直接进入顶层声明 | 随工具准入或定义变化更新 | 默认命中 Kimi 系列，及 `dynamic.inlineModels` 的其它路由 |
| `declare` | `tool_load` 后进入顶层声明 | 会变化，可能使旧缓存失效 | 命中 `declareOnLoad` 的其它路由 |
| `tail` | 插件持久化的普通上下文消息 | 保持初始基线 | 能按文本定义调用工具的其它模型 |

优先级为 `responses` → `inline` → `declare` → `tail`。`responses.routes` 默认为空；每条规则的 `provider` 精确匹配，`models` 支持大小写不敏感的 `*` 通配、整串匹配，空数组表示该 provider 的全部模型。

## 安装与开发

需要 DSH `^0.4.1-alpha.1` 与 Node.js `^24.22.3 || >=26.13.1`。插件配置通过 `@dsh-plugin/dsh-config-api` 管理，持久化路径保持为 `<profile>/config/dsh-dynamic-tools/config.json`，与 `@dsh-plugin/dsh-llm-enhancement` 模型卡片开关直接兼容。

```powershell
dsh plugin --profile web add @dsh-plugin/dsh-dynamic-tools
```

本地验证：

```powershell
npm install --ignore-scripts
npm run typecheck
npm run build
npm test
```

动态工具仓库跟踪 `lib/`，修改源码后需要重新构建并重启测试实例。

## 配置

```yaml
- id: dynamic-tools
  config:
    dynamic:
      names: ['exit_plan_mode']
      prefixes: ['mcp__']
      inlineModels: ['kimi*', 'k2*', 'k3*', '*/kimi*', '*/k2*', '*/k3*']
      inlineProviders: []
    disclosure:
      mode: schema
      requireLoad: false
    responses:
      routes:
        - provider: mclans-gpt
          models: ['gpt-*', 'my-gpt-alias']
    declareOnLoad:
      models: ['gpt*', 'o1*', 'o3*', 'o4*', 'chatgpt*', 'codex*']
      providers: []
```

模型卡片中的“启用原生工具路由”开关由配套插件 `@dsh-plugin/dsh-llm-enhancement` 提供，通过 `@dsh-plugin/dsh-config-api` 的 `dsh-dynamic-tools` 路由读写 `responses.overrides`，精确选择优先于 `responses.routes` 通配规则。

| 字段 | 默认 | 行为 |
| --- | --- | --- |
| `installExistingAgents` | `true` | 对已存在的 Agent 安装控制器 |
| `skipPresets` | `['ptc']` | 保留这些预设自己的工具组合 |
| `dynamic.names` | `['exit_plan_mode']` | 首次捕获时从静态头部排除的精确名称 |
| `dynamic.prefixes` | `[]` | 按前缀排除，如 `mcp__` |
| `dynamic.inlineNames` | `[]` | 强制进入初始头部；`tool_load` 始终列入 |
| `dynamic.inlineModels` | Kimi/K2/K3 及命名空间规则 | 命中后所有当前准入工具直接进入顶层，无需 `tool_load`；空数组匹配全部模型 |
| `dynamic.inlineProviders` | `[]` | 全量内联的 provider 通配规则，空表示不限 |
| `disclosure.mode` | `schema` | 自动披露定义；`names` 只公告名称，等待 `tool_load` |
| `disclosure.requireLoad` | `false` | 为 true 时只公告名称，加载成功并保存后才允许动态调用 |
| `disclosure.maxToolsPerMessage` | `8` | 每条声明或通知的工具数上限 |
| `disclosure.maxSchemaBytes` | `6000` | 单个 schema 的 UTF-8 字节上限 |
| `disclosure.maxMessageBytes` | `20000` | 消息 UTF-8 字节上限 |
| `disclosure.announceRemovals` | `true` | `tail`/`declare` 策略的移除公告开关 |
| `responses.routes` | `[]` | 显式走 DSH 原生 `ToolHistory` 的 provider/model 规则 |
| `responses.overrides` | `[]` | 模型卡片的精确选择，`enabled` 优先于通配规则 |
| `declareOnLoad.models` | GPT/o 系列规则 | 未命中原生与全量内联规则时，匹配这些模型走按需顶层声明 |
| `declareOnLoad.providers` | `[]` | `declareOnLoad` 的 provider 通配规则，空表示不限 |
| `unavailableReasons` | 含 `exit_plan_mode` | 未准入工具的模型可见拒绝原因 |
| `maxParallelCalls` | `10` | 宿主未给出并发上限时使用 |
