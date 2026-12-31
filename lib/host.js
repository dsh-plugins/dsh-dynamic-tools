import { defineTool, projectToolSchema, ToolContextUnavailableError } from '@deepseek-ai/dsh-tools';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
/** 递归冻结对象及其嵌套数组/属性，确保已捕获的工具 schema 不被下游原地修改。 */
export function deepFreeze(value, seen = new WeakSet()) {
    if (value === null || typeof value !== 'object')
        return value;
    const obj = value;
    if (seen.has(obj) || Object.isFrozen(obj))
        return value;
    seen.add(obj);
    for (const key of Reflect.ownKeys(obj)) {
        const nested = obj[key];
        deepFreeze(nested, seen);
    }
    return Object.freeze(value);
}
/** 绑定 DSH 0.4.1-alpha.1 原生宿主函数。 */
export function hostBindings() {
    return {
        defineTool,
        projectToolSchema,
        ToolContextUnavailableError,
        createUserMessage,
        deepFreeze,
    };
}
