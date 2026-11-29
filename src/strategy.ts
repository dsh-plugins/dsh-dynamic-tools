/** 按显式 Responses、全量内联、declareOnLoad 和 tail 的顺序选择动态工具协议。 */

/** How one Agent's dynamic tools reach the model. */
export type ToolStrategy = 'tail' | 'declare' | 'responses' | 'inline'

/** provider 精确匹配；models 沿用大小写不敏感的 * 通配规则。 */
export interface ResponsesRoute {
  readonly provider: string
  readonly models: readonly string[]
}

/** 模型卡片的精确选择优先于通配路由，关闭单个模型时保留其它模型的规则。 */
export interface ResponsesOverride {
  readonly provider: string
  readonly model: string
  readonly enabled: boolean
}

/** 原生路由和模型卡片共同使用的持久化设置。 */
export interface ResponsesSettings {
  readonly routes: readonly ResponsesRoute[]
  readonly overrides?: readonly ResponsesOverride[]
}

/** Route matching rules for the declare-on-load strategy. */
export interface StrategyRules {
  /** Model-id patterns; an empty list matches every model. */
  readonly models: readonly string[]
  /** Provider-route patterns; an empty list matches every provider. */
  readonly providers: readonly string[]
  readonly responses?: readonly ResponsesRoute[]
  readonly responsesOverrides?: readonly ResponsesOverride[]
  /** 全量内联的模型和 provider 规则；未提供时禁用该策略，空数组匹配全部。 */
  readonly inlineModels?: readonly string[]
  readonly inlineProviders?: readonly string[]
}

/** Kimi 模型直接从顶层声明调用工具，不能依赖 tail 文本定义。 */
export const DEFAULT_INLINE_MODELS: readonly string[] = Object.freeze([
  'kimi*',
  'k2*',
  'k3*',
  '*/kimi*',
  '*/k2*',
  '*/k3*',
])

/** Model families whose routes call only tools declared in the request. */
export const DEFAULT_DECLARE_MODELS: readonly string[] = Object.freeze([
  'gpt*',
  'o1*',
  'o3*',
  'o4*',
  'chatgpt*',
  'codex*',
])

/** Everything a pattern-match treats literally, apart from `*`. */
const REGEX_SPECIALS = /[.+?^${}()|[\]\\]/g

/**
 * Match one identifier against a `*` wildcard pattern, ignoring case.
 *
 * The `*` is the only metacharacter; every other character is literal, so a
 * model id containing `.` or `-` matches only itself. The pattern is anchored,
 * so `gpt*` does not match `x-gpt-6`.
 *
 * @param pattern - glob-like pattern from configuration.
 * @param value - model id or provider route to test.
 * @returns whether the whole value matches the whole pattern.
 */
export function patternMatches(pattern: string, value: string): boolean {
  const source = pattern.replace(REGEX_SPECIALS, '\\$&').split('*').join('.*')
  return new RegExp(`^${source}$`, 'i').test(value)
}

function matchesAny(patterns: readonly string[], value: string): boolean {
  return patterns.length === 0 || patterns.some(pattern => patternMatches(pattern, value))
}

/** 模型卡片与执行器共用优先级，避免界面状态和实际请求策略不一致。 */
export function responsesEnabled(selection: { readonly provider: string, readonly model: string }, settings: ResponsesSettings): boolean {
  const override = settings.overrides?.findLast(item => item.provider === selection.provider && item.model === selection.model)
  return override?.enabled ?? settings.routes.some(route => route.provider === selection.provider && matchesAny(route.models, selection.model))
}

/**
 * Decide how one step's route receives dynamic tools.
 *
 * A missing selection cannot be classified, so it keeps the tail strategy: the
 * declaration head must never be guessed into a different shape.
 *
 * @param selection - route the step fixed for its request, when one is recorded.
 * @param rules - configured declare-on-load matching rules.
 * @returns 显式原生路由优先，其次按需声明，其余使用尾部文本。
 */
export function selectStrategy(
  selection: { readonly provider: string, readonly model: string } | undefined,
  rules: StrategyRules,
): ToolStrategy {
  if (selection === undefined) { return 'tail' }
  if (responsesEnabled(selection, { routes: rules.responses ?? [], overrides: rules.responsesOverrides })) { return 'responses' }
  if (rules.inlineModels !== undefined && rules.inlineProviders !== undefined
    && matchesAny(rules.inlineModels, selection.model) && matchesAny(rules.inlineProviders, selection.provider)) { return 'inline' }
  if (!matchesAny(rules.models, selection.model)) { return 'tail' }
  if (!matchesAny(rules.providers, selection.provider)) { return 'tail' }
  return 'declare'
}
