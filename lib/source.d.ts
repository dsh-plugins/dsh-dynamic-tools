/**
 * The message source this plugin records, declared once so every module and the
 * fold agree on it.
 *
 * @module dsh-dynamic-tools/source
 */
import type { ContextFormed } from '@deepseek-ai/dsh-llm';
/** 单个 Responses `additional_tools` 函数工具定义。 */
export interface ResponsesToolAdditionTool {
    readonly type: 'function';
    readonly name: string;
    readonly description: string;
    readonly parameters: Record<string, unknown>;
    readonly strict: false;
}
/** 持久化的原生追加定义批次。 */
export interface ResponsesToolAddition {
    readonly version: 1;
    readonly id: string;
    readonly tools: readonly ResponsesToolAdditionTool[];
}
/** 从历史消息投影出的原生追加记录。 */
export interface ResponsesToolAdditionRecord {
    readonly messageId: string;
    readonly sourceKind: string;
    readonly text: string;
    readonly addition: ResponsesToolAddition;
}
/** 公告记录保存定义签名，使未加载的同名更新仍能与已公告版本区分。 */
export interface ResponsesToolNotice {
    readonly version: 1;
    readonly added: readonly {
        readonly name: string;
        readonly signature: string;
    }[];
    readonly removed: readonly string[];
}
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        'dynamic-tools': {
            kind: 'dynamic-tools';
            responsesToolAddition?: ResponsesToolAddition;
            responsesToolNotice?: ResponsesToolNotice;
        } & ContextFormed;
    }
}
/** Message source kind used for every disclosure and loaded definition. */
export declare const SOURCE_KIND: "dynamic-tools";
/** 静态加载入口名称，原生接管已有会话时可在历史中补齐。 */
export declare const TOOL_LOAD_NAME = "tool_load";
/** Type of {@link SOURCE_KIND}. */
export type SourceKind = typeof SOURCE_KIND;
