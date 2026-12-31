import type { Context } from '@deepseek-ai/cordis'
import type { Agent, PreStepDecision } from '@deepseek-ai/dsh-agent'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { ToolSchemaLike } from './catalog.ts'
import { oversizedNames, planDisclosure, type DisclosureLimits } from './disclosure.ts'
import type { DisclosureHistory } from './history.ts'
import type { HostBindings } from './host.ts'
import { renderDisclosure } from './render.ts'
import type { SourceKind } from './source.ts'
import type { ToolStrategy } from './strategy.ts'

/** 披露依赖当前步准入与已保存历史，不维护预提交的加载状态。 */
export interface DiscloseOptions {
  readonly host: HostBindings
  readonly history: DisclosureHistory
  readonly sourceKind: SourceKind
  readonly limits: DisclosureLimits
  readonly requireLoad: boolean
  readonly announceRemovals: boolean
  readonly prepareStep?: (agent: Agent) => void
  readonly strategy: (agent: Agent) => ToolStrategy | undefined
  readonly catalogNames: (agent: Agent) => ReadonlySet<string>
  readonly project?: (agent: Agent, definition: ToolDefinition) => ToolSchemaLike
  readonly admitted: (agent: Agent) => readonly ToolDefinition[] | undefined
}

/** 其它 pre-step 处理完成后生成待提交消息，异常沿宿主失败管线报告。 */
export function registerDisclosure(ctx: Context, options: DiscloseOptions): void {
  const reported = new WeakMap<Agent, Set<string>>()
  const report = (agent: Agent, key: string, emit: () => void): void => {
    const keys = reported.get(agent) ?? new Set<string>()
    if (keys.has(key)) { return }
    reported.set(agent, keys.add(key))
    emit()
  }
  ctx.on('agent/pre-step', async ({ agent, signal }, next): Promise<PreStepDecision> => {
    const decision = await next()
    if (decision.kind === 'reject' || signal.aborted) { return decision }
    options.prepareStep?.(agent)
    const admitted = options.admitted(agent)
    if (!admitted) { return decision }
    const strategy = options.strategy(agent) ?? 'tail'
    // `inline` 已将全部准入工具放入顶层声明；`responses` 复用 DSH 0.4.1-alpha.1 原生 ToolHistory 机制。
    if (strategy === 'inline' || strategy === 'responses') { return decision }
    const catalog = options.catalogNames(agent)
    const all = admitted.map(definition => options.project?.(agent, definition) ?? options.host.projectToolSchema(definition, true))
    const candidates = all.filter(schema => !catalog.has(schema.name))
    const state = options.history.read(agent, strategy)
    const limits = strategy === 'declare' || options.requireLoad ? { ...options.limits, mode: 'names' as const } : options.limits
    for (const name of state.damaged) { report(agent, `damaged:${name}`, () => ctx.logger.warn('dsh-dynamic-tools: 定义 %s 损坏，将重新披露', name)) }
    const oversized = oversizedNames(candidates, limits)
    for (const name of oversized) { report(agent, `oversized:${name}`, () => ctx.logger.warn('dsh-dynamic-tools: %s 超过声明大小限制，tool_load 将报告 tooLarge', name)) }
    const available = new Set(candidates.map(schema => schema.name))
    const removed = options.announceRemovals ? [...state.disclosed.keys()].filter(name => !available.has(name) && !catalog.has(name)) : []
    const messages = planDisclosure(candidates, removed, state, limits).map(batch => options.host.createUserMessage({
      content: [{ type: 'text', text: renderDisclosure(batch, strategy) }],
      source: { kind: options.sourceKind, form: 'catalog' },
    }))
    return messages.length ? { ...decision, messages: [...decision.messages, ...messages] } : decision
  })
}
