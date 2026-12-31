import { defineTool, projectToolSchema, ToolContextUnavailableError } from '@deepseek-ai/dsh-tools';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
/** 递归冻结对象及其嵌套数组/属性，确保已捕获的工具 schema 不被下游原地修改。 */
export declare function deepFreeze<T>(value: T, seen?: WeakSet<object>): T;
/** 绑定 DSH 0.4.1-alpha.1 原生宿主函数。 */
export declare function hostBindings(): {
    defineTool: typeof defineTool;
    projectToolSchema: typeof projectToolSchema;
    ToolContextUnavailableError: typeof ToolContextUnavailableError;
    createUserMessage: typeof createUserMessage;
    deepFreeze: typeof deepFreeze;
};
/** 每次安装独享的宿主函数引用，便于测试注入替代实现。 */
export type HostBindings = ReturnType<typeof hostBindings>;
