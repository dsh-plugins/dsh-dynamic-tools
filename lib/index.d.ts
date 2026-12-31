/** 冻结工具头部，按路由选择原生机制（responses）、全量内联（inline）、按需声明（declare）或尾部文本披露（tail）。 */
import z from '@deepseek-ai/schemastery';
import type { Context } from '@deepseek-ai/cordis';
/** Cordis plugin name. */
export declare const name = "@dsh-plugin/dsh-dynamic-tools";
/** Services the plugin registers into. */
export declare const inject: string[];
/** Tool-selection and disclosure settings. */
export interface Config {
    /** Install for agents that already exist when this plugin loads. */
    installExistingAgents: boolean;
    /** Preset ids left untouched, so their own composition keeps the declaration path. */
    skipPresets: string[];
    dynamic: {
        /** Exact tool names disclosed at the conversation tail. */
        names: string[];
        /** Tool-name prefixes disclosed at the conversation tail. */
        prefixes: string[];
        /** Exact names forced into the frozen head. */
        inlineNames: string[];
        /** 全部当前准入工具直接进入顶层的模型规则。 */
        inlineModels: string[];
        /** 全量内联的 provider 规则，空数组匹配全部 provider。 */
        inlineProviders: string[];
    };
    disclosure: {
        /** Attach definitions to the disclosure, or announce names for `tool_load`. */
        mode: 'schema' | 'names';
        /** Require `tool_load` before a dynamic tool may run. */
        requireLoad: boolean;
        /** Maximum tools announced in one message. */
        maxToolsPerMessage: number;
        /** Maximum bytes of one attached definition. */
        maxSchemaBytes: number;
        /** Maximum bytes of one disclosure message. */
        maxMessageBytes: number;
        /** Announce tools that stop being available. */
        announceRemovals: boolean;
    };
    declareOnLoad: {
        /** Model-id patterns whose routes declare loaded tools instead of reading the tail. */
        models: string[];
        /** Provider-route patterns restricted to that handling; empty matches every provider. */
        providers: string[];
    };
    /** 仅显式配置的 Responses 路由走 DSH 原生 ToolHistory 机制。 */
    responses: {
        routes: {
            provider: string;
            models: string[];
        }[];
        overrides?: {
            provider: string;
            model: string;
            enabled: boolean;
        }[];
    };
    /** Model-facing reason reported when a declared tool is not admitted. */
    unavailableReasons: Record<string, string>;
    /** Concurrency used when the loop supplies no limit. */
    maxParallelCalls: number;
}
/** Schemastery validation; invalid values fail at load. */
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    installExistingAgents: z<boolean, boolean, "defined">;
    skipPresets: z<string[], string[], "defined">;
    dynamic: z<Schemastery.ObjectS<NoInfer<{
        names: z<string[], string[], "defined">;
        prefixes: z<string[], string[], "defined">;
        inlineNames: z<string[], string[], "defined">;
        inlineModels: z<string[], string[], "defined">;
        inlineProviders: z<string[], string[], "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        names: z<string[], string[], "defined">;
        prefixes: z<string[], string[], "defined">;
        inlineNames: z<string[], string[], "defined">;
        inlineModels: z<string[], string[], "defined">;
        inlineProviders: z<string[], string[], "defined">;
    }>>, "defined">;
    disclosure: z<Schemastery.ObjectS<NoInfer<{
        mode: z<"schema" | "names", "schema" | "names", "defined">;
        requireLoad: z<boolean, boolean, "defined">;
        maxToolsPerMessage: z<number, number, "defined">;
        maxSchemaBytes: z<number, number, "defined">;
        maxMessageBytes: z<number, number, "defined">;
        announceRemovals: z<boolean, boolean, "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        mode: z<"schema" | "names", "schema" | "names", "defined">;
        requireLoad: z<boolean, boolean, "defined">;
        maxToolsPerMessage: z<number, number, "defined">;
        maxSchemaBytes: z<number, number, "defined">;
        maxMessageBytes: z<number, number, "defined">;
        announceRemovals: z<boolean, boolean, "defined">;
    }>>, "defined">;
    declareOnLoad: z<Schemastery.ObjectS<NoInfer<{
        models: z<string[], string[], "defined">;
        providers: z<string[], string[], "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        models: z<string[], string[], "defined">;
        providers: z<string[], string[], "defined">;
    }>>, "defined">;
    responses: z<Schemastery.ObjectS<NoInfer<{
        routes: z<({
            provider?: string | null | undefined;
            models?: string[] | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "defined">;
            models: z<string[], string[], "defined">;
        }>>[], "defined">;
        overrides: z<({
            provider?: string | null | undefined;
            model?: string | null | undefined;
            enabled?: boolean | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "defined">;
            model: z<string, string, "defined">;
            enabled: z<boolean, boolean, "defined">;
        }>>[], "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        routes: z<({
            provider?: string | null | undefined;
            models?: string[] | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "defined">;
            models: z<string[], string[], "defined">;
        }>>[], "defined">;
        overrides: z<({
            provider?: string | null | undefined;
            model?: string | null | undefined;
            enabled?: boolean | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "defined">;
            model: z<string, string, "defined">;
            enabled: z<boolean, boolean, "defined">;
        }>>[], "defined">;
    }>>, "defined">;
    unavailableReasons: z<import("@deepseek-ai/cosmokit").Dict<string, string>, import("@deepseek-ai/cosmokit").Dict<string, string>, "defined">;
    maxParallelCalls: z<number, number, "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    installExistingAgents: z<boolean, boolean, "defined">;
    skipPresets: z<string[], string[], "defined">;
    dynamic: z<Schemastery.ObjectS<NoInfer<{
        names: z<string[], string[], "defined">;
        prefixes: z<string[], string[], "defined">;
        inlineNames: z<string[], string[], "defined">;
        inlineModels: z<string[], string[], "defined">;
        inlineProviders: z<string[], string[], "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        names: z<string[], string[], "defined">;
        prefixes: z<string[], string[], "defined">;
        inlineNames: z<string[], string[], "defined">;
        inlineModels: z<string[], string[], "defined">;
        inlineProviders: z<string[], string[], "defined">;
    }>>, "defined">;
    disclosure: z<Schemastery.ObjectS<NoInfer<{
        mode: z<"schema" | "names", "schema" | "names", "defined">;
        requireLoad: z<boolean, boolean, "defined">;
        maxToolsPerMessage: z<number, number, "defined">;
        maxSchemaBytes: z<number, number, "defined">;
        maxMessageBytes: z<number, number, "defined">;
        announceRemovals: z<boolean, boolean, "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        mode: z<"schema" | "names", "schema" | "names", "defined">;
        requireLoad: z<boolean, boolean, "defined">;
        maxToolsPerMessage: z<number, number, "defined">;
        maxSchemaBytes: z<number, number, "defined">;
        maxMessageBytes: z<number, number, "defined">;
        announceRemovals: z<boolean, boolean, "defined">;
    }>>, "defined">;
    declareOnLoad: z<Schemastery.ObjectS<NoInfer<{
        models: z<string[], string[], "defined">;
        providers: z<string[], string[], "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        models: z<string[], string[], "defined">;
        providers: z<string[], string[], "defined">;
    }>>, "defined">;
    responses: z<Schemastery.ObjectS<NoInfer<{
        routes: z<({
            provider?: string | null | undefined;
            models?: string[] | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "defined">;
            models: z<string[], string[], "defined">;
        }>>[], "defined">;
        overrides: z<({
            provider?: string | null | undefined;
            model?: string | null | undefined;
            enabled?: boolean | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "defined">;
            model: z<string, string, "defined">;
            enabled: z<boolean, boolean, "defined">;
        }>>[], "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        routes: z<({
            provider?: string | null | undefined;
            models?: string[] | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "defined">;
            models: z<string[], string[], "defined">;
        }>>[], "defined">;
        overrides: z<({
            provider?: string | null | undefined;
            model?: string | null | undefined;
            enabled?: boolean | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "defined">;
            model: z<string, string, "defined">;
            enabled: z<boolean, boolean, "defined">;
        }>>[], "defined">;
    }>>, "defined">;
    unavailableReasons: z<import("@deepseek-ai/cosmokit").Dict<string, string>, import("@deepseek-ai/cosmokit").Dict<string, string>, "defined">;
    maxParallelCalls: z<number, number, "defined">;
}>>, "plain">;
/**
 * Register the load tool, per-agent catalog tracking, stream projection, pre-step disclosure, and pre-execute guard.
 * @param ctx - plugin context owning every registration.
 * @param config - validated plugin configuration.
 */
export declare function apply(ctx: Context, config: Config): Promise<void>;
