/** 冻结工具头部，按路由选择原生机制（responses）、全量内联（inline）、按需声明（declare）或尾部文本披露（tail）。 */

import z from '@deepseek-ai/schemastery'
import { defineConfig, registerPluginConfig } from '@dsh-plugin/dsh-config-api/host'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ClassificationRules } from './catalog.ts'
import { registerDisclosure, type DiscloseOptions } from './disclose.ts'
import type { StableCatalogExecutor } from './executor.ts'
import { installAgent, type InstallOptions } from './install.ts'
import { SOURCE_KIND } from './source.ts'
import { DEFAULT_DECLARE_MODELS, DEFAULT_INLINE_MODELS, type StrategyRules, type ToolStrategy } from './strategy.ts'
import { createToolLoad, TOOL_LOAD_NAME } from './tool-load.ts'
import { hostBindings } from './host.ts'
import { DisclosureHistory } from './history.ts'

/** Cordis plugin name. */
export const name = '@dsh-plugin/dsh-dynamic-tools'

/** Services the plugin registers into. */
export const inject = ['tools', 'agents', 'agentPresets', 'systemPrompt', 'llm']

/** Tool-selection and disclosure settings. */
export interface Config {
  /** Install for agents that already exist when this plugin loads. */
  installExistingAgents: boolean
  /** Preset ids left untouched, so their own composition keeps the declaration path. */
  skipPresets: string[]
  dynamic: {
    /** Exact tool names disclosed at the conversation tail. */
    names: string[]
    /** Tool-name prefixes disclosed at the conversation tail. */
    prefixes: string[]
    /** Exact names forced into the frozen head. */
    inlineNames: string[]
    /** 全部当前准入工具直接进入顶层的模型规则。 */
    inlineModels: string[]
    /** 全量内联的 provider 规则，空数组匹配全部 provider。 */
    inlineProviders: string[]
  }
  disclosure: {
    /** Attach definitions to the disclosure, or announce names for `tool_load`. */
    mode: 'schema' | 'names'
    /** Require `tool_load` before a dynamic tool may run. */
    requireLoad: boolean
    /** Maximum tools announced in one message. */
    maxToolsPerMessage: number
    /** Maximum bytes of one attached definition. */
    maxSchemaBytes: number
    /** Maximum bytes of one disclosure message. */
    maxMessageBytes: number
    /** Announce tools that stop being available. */
    announceRemovals: boolean
  }
  declareOnLoad: {
    /** Model-id patterns whose routes declare loaded tools instead of reading the tail. */
    models: string[]
    /** Provider-route patterns restricted to that handling; empty matches every provider. */
    providers: string[]
  }
  /** 仅显式配置的 Responses 路由走 DSH 原生 ToolHistory 机制。 */
  responses: {
    routes: { provider: string, models: string[] }[]
    overrides?: { provider: string, model: string, enabled: boolean }[]
  }
  /** Model-facing reason reported when a declared tool is not admitted. */
  unavailableReasons: Record<string, string>
  /** Concurrency used when the loop supplies no limit. */
  maxParallelCalls: number
}

/** Schemastery validation; invalid values fail at load. */
export const Config = z.object({
  installExistingAgents: z.boolean().default(true)
    .description('Install for agents that already exist when this plugin loads.'),
  skipPresets: z.array(z.string()).default(['ptc'])
    .description('Preset ids whose own tool composition keeps the declaration path.'),
  dynamic: z.object({
    names: z.array(z.string()).default(['exit_plan_mode'])
      .description('Exact tool names disclosed at the conversation tail.'),
    prefixes: z.array(z.string()).default([])
      .description('Tool-name prefixes disclosed at the conversation tail.'),
    inlineNames: z.array(z.string()).default([])
      .description('Exact names forced into the frozen head.'),
    inlineModels: z.array(z.string()).default([...DEFAULT_INLINE_MODELS])
      .description('Model-id patterns whose admitted tools all enter the top-level declarations; empty matches every model.'),
    inlineProviders: z.array(z.string()).default([])
      .description('Provider-route patterns restricted to full inlining; empty matches every provider.'),
  }).default({}),
  disclosure: z.object({
    mode: z.union(['schema', 'names']).default('schema')
      .description('Attach definitions to the disclosure, or announce names for tool_load.'),
    requireLoad: z.boolean().default(false)
      .description('Require tool_load before a dynamic tool may run.'),
    maxToolsPerMessage: z.number().min(1).default(8)
      .description('Maximum tools announced in one message.'),
    maxSchemaBytes: z.number().min(1).default(6000)
      .description('Maximum bytes of one attached definition.'),
    maxMessageBytes: z.number().min(1).default(20000)
      .description('Maximum bytes of one disclosure message.'),
    announceRemovals: z.boolean().default(true)
      .description('Announce tools that stop being available.'),
  }).default({}),
  declareOnLoad: z.object({
    models: z.array(z.string()).default([...DEFAULT_DECLARE_MODELS])
      .description('Model-id patterns whose routes call only declared tools; dynamic tools are loaded on demand there.'),
    providers: z.array(z.string()).default([])
      .description('Provider-route patterns restricted to that handling; empty matches every provider.'),
  }).default({}),
  responses: z.object({
    routes: z.array(z.object({
      provider: z.string().required(),
      models: z.array(z.string()).default([]),
    })).default([]),
    overrides: z.array(z.object({
      provider: z.string().required(),
      model: z.string().required(),
      enabled: z.boolean().default(false),
    })).default([]),
  }).default({}),
  unavailableReasons: z.dict(z.string()).default({
    exit_plan_mode: 'Plan mode is not active in this session. Ask the user to switch to plan mode, then call it again.',
  }).description('Model-facing reason reported when a declared tool is not admitted.'),
  maxParallelCalls: z.number().min(1).default(10)
    .description('Concurrency used when the loop supplies no limit.'),
})

/**
 * Compose validated settings into the two halves the plugin registers.
 * @param config - validated plugin configuration.
 * @returns classification, execution, and disclosure settings.
 */
function resolveSettings(config: Config): {
  rules: ClassificationRules
  strategyRules: StrategyRules
  install: Omit<InstallOptions, 'executors' | 'reported' | 'host' | 'history'>
  disclose: Omit<DiscloseOptions, 'strategy' | 'catalogNames' | 'admitted' | 'host' | 'history'>
} {
  const strategyRules: StrategyRules = {
    models: config.declareOnLoad.models,
    providers: config.declareOnLoad.providers,
    get inlineModels() { return config.dynamic.inlineModels },
    get inlineProviders() { return config.dynamic.inlineProviders },
    get responses() { return config.responses.routes },
    get responsesOverrides() { return config.responses.overrides },
  }
  const inlineNames = config.dynamic.inlineNames.includes(TOOL_LOAD_NAME)
    ? config.dynamic.inlineNames
    : [...config.dynamic.inlineNames, TOOL_LOAD_NAME]
  const rules: ClassificationRules = {
    dynamicNames: config.dynamic.names,
    dynamicPrefixes: config.dynamic.prefixes,
    inlineNames,
  }
  return {
    rules,
    strategyRules,
    install: {
      sourceKind: SOURCE_KIND,
      rules,
      executor: {
        requireLoad: config.disclosure.requireLoad,
        unavailableReasons: config.unavailableReasons,
        maxParallelCalls: config.maxParallelCalls,
        strategyRules,
        loadToolName: TOOL_LOAD_NAME,
      },
      skipPresets: config.skipPresets,
    },
    disclose: {
      sourceKind: SOURCE_KIND,
      limits: {
        mode: config.disclosure.mode,
        maxToolsPerMessage: config.disclosure.maxToolsPerMessage,
        maxSchemaBytes: config.disclosure.maxSchemaBytes,
        maxMessageBytes: config.disclosure.maxMessageBytes,
      },
      announceRemovals: config.disclosure.announceRemovals,
      requireLoad: config.disclosure.requireLoad,
    },
  }
}

/**
 * Register the load tool, per-agent catalog tracking, stream projection, pre-step disclosure, and pre-execute guard.
 * @param ctx - plugin context owning every registration.
 * @param config - validated plugin configuration.
 */
export async function apply(ctx: Context, config: Config): Promise<void> {
  const host = hostBindings()
  const history = new DisclosureHistory()
  const preferences = await registerPluginConfig<{ responses: Config['responses'] }>(
    ctx as unknown as Parameters<typeof registerPluginConfig>[0],
    defineConfig({
      id: 'dsh-dynamic-tools',
      packageName: name,
      title: '动态工具',
      fields: [{
        type: 'object',
        key: 'responses',
        label: 'Responses 原生声明',
        fields: [{
          type: 'array',
          key: 'routes',
          label: '启用路由',
          default: config.responses.routes.map(route => ({ provider: route.provider, models: [...route.models] })),
          description: '填写使用 DSH 原生 ToolHistory 机制的 Responses 路由。provider 精确匹配，models 支持 *，空数组匹配全部模型。',
          item: {
            type: 'object',
            label: '路由',
            fields: [
              { type: 'text', key: 'provider', label: 'Provider ID', required: true },
              { type: 'array', key: 'models', label: '模型规则', default: [], item: { type: 'text', label: '模型规则' } },
            ],
          },
        }, {
          type: 'array',
          key: 'overrides',
          label: '模型卡片选择',
          default: (config.responses.overrides ?? []).map(item => ({ ...item })),
          description: '模型卡片的精确选择优先于启用路由；删除对应项后恢复通配规则。',
          item: {
            type: 'object',
            label: '模型',
            fields: [
              { type: 'text', key: 'provider', label: 'Provider ID', required: true },
              { type: 'text', key: 'model', label: '模型 ID', required: true },
              { type: 'boolean', key: 'enabled', label: '启用原生工具路由', default: false },
            ],
          },
        }],
      }],
    }),
  )
  config = { ...config, responses: preferences.get().value.responses }
  preferences.watch(({ value }) => { config.responses = value.responses })

  const settings = resolveSettings(config)
  const executors = new WeakMap<Agent, StableCatalogExecutor>()
  const release = new WeakMap<Agent, () => void>()
  const reported = new WeakSet<Agent>()
  const installOptions: InstallOptions = { ...settings.install, executors, reported, host, history }
  const strategyOf = (agent: Agent): ToolStrategy | undefined => executors.get(agent)?.planStrategy()
  const declaredNamesOf = (agent: Agent): ReadonlySet<string> => executors.get(agent)?.declaredNames() ?? new Set()
  const admitted = (agent: Agent) => executors.get(agent)?.admittedDefinitions()
  const project = (agent: Agent, definition: Parameters<StableCatalogExecutor['projectDefinition']>[0]) =>
    executors.get(agent)?.projectDefinition(definition) ?? host.projectToolSchema(definition, true)

  const rewrittenRequests = new WeakSet<object>()
  ctx.on('llm/stream', (options, next) => {
    if (rewrittenRequests.has(options) || !options.sessionId || options.purpose !== undefined) { return next() }
    const agent = ctx.agents.list().find(candidate => candidate.session.id === options.sessionId)
    const executor = agent && executors.get(agent)
    if (!agent || !executor) { return next() }
    const currentTools = ctx.tools.getAll(agent)
    const projected = executor.describe(currentTools)
    if (executor.planStrategy() === 'responses') {
      // Responses 路由直接复用 DSH 0.4.1-alpha.1 原生 ToolHistory 与协议投影。
      return next()
    }
    const { toolHistory: _toolHistory, ...rest } = options
    const nextOptions = {
      ...rest,
      tools: projected.schemas.map(schema => ({ name: schema.name, description: schema.description, parameters: schema.parameters })),
    }
    rewrittenRequests.add(nextOptions)
    return ctx.llm.stream(nextOptions)
  })

  ctx.on('tools/pre-execute', async (exec, next) => {
    const agent = exec.agent
    const executor = agent && executors.get(agent)
    if (!agent || !executor) { return next() }
    const admittedNames = new Set(ctx.tools.getAll(agent).map(definition => definition.name))
    const denial = executor.checkPreExecute(exec.name, admittedNames)
    if (denial !== undefined) { return { kind: 'deny', reason: denial } }
    return next()
  })

  ctx.effect(() => ctx.tools.register(createToolLoad({
    sourceKind: SOURCE_KIND,
    host, history, admitted, project,
    limits: settings.disclose.limits,
    strategy: strategyOf,
    declaredNames: declaredNamesOf,
  })), `dsh-dynamic-tools: register ${TOOL_LOAD_NAME}`)

  ctx.on('agent/created', ({ agent }) => {
    installAgent(ctx, agent, installOptions, release)
    return undefined
  })

  ctx.on('agent/disposed', ({ agent }) => {
    release.get(agent)?.()
  })

  if (config.installExistingAgents) {
    const agents = ctx.get('agents')
    for (const agent of agents?.list() ?? []) { installAgent(ctx, agent, installOptions, release) }
  }

  registerDisclosure(ctx, {
    ...settings.disclose,
    host, history,
    prepareStep: agent => {
      const executor = executors.get(agent)
      if (!executor) { return }
      executor.describe(ctx.tools.getAll(agent))
    },
    strategy: strategyOf,
    catalogNames: declaredNamesOf,
    admitted, project,
  })
}
