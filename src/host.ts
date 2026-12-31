import { defineTool, projectToolSchema, ToolContextUnavailableError } from '@deepseek-ai/dsh-tools'
import { createUserMessage } from '@deepseek-ai/dsh-llm'

/** 递归冻结对象及其嵌套数组/属性，确保已捕获的工具 schema 不被下游原地修改。 */
export function deepFreeze<T>(value: T, seen = new WeakSet<object>()): T {
  if (value === null || typeof value !== 'object') return value
  const obj = value as object
  if (seen.has(obj) || Object.isFrozen(obj)) return value
  seen.add(obj)
  for (const key of Reflect.ownKeys(obj)) {
    const nested = (obj as Record<PropertyKey, unknown>)[key]
    deepFreeze(nested, seen)
  }
  return Object.freeze(value)
}

/** 绑定 DSH 0.4.1-alpha.1 原生宿主函数。 */
export function hostBindings() {
  return {
    defineTool,
    projectToolSchema,
    ToolContextUnavailableError,
    createUserMessage,
    deepFreeze,
  }
}

/** 每次安装独享的宿主函数引用，便于测试注入替代实现。 */
export type HostBindings = ReturnType<typeof hostBindings>
