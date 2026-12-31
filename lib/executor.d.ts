/** 保持声明基线稳定，按策略投影顶层工具列表，并为 `tools/pre-execute` 提供准入与按需加载校验。 */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { HostBindings } from './host.ts';
import { type ClassificationRules, type ToolSchemaLike } from './catalog.ts';
import type { DisclosedEntry } from './disclosure.ts';
import { type StrategyRules, type ToolStrategy } from './strategy.ts';
/** Delivered disclosure state shared with the pre-step listener. */
export interface DisclosureStateHandle {
    /** Definitions the model has been told about. */
    disclosed(): ReadonlyMap<string, DisclosedEntry>;
    /** Names whose definition was delivered through `tool_load`. */
    loaded(): ReadonlySet<string>;
    /** Definitions the model has read, in delivery order. */
    definitions(): ReadonlyMap<string, ToolSchemaLike>;
}
/** Runtime settings the controller reads on every step. */
export interface ExecutorOptions {
    /** Whether a dynamic tool must be loaded before it may run. */
    readonly requireLoad: boolean;
    /** Configured denial reasons by tool name. */
    readonly unavailableReasons: Readonly<Record<string, string>>;
    /** Concurrency used when the loop supplies no limit. */
    readonly maxParallelCalls: number;
    /** Route matching rules for the declare-on-load strategy. */
    readonly strategyRules: StrategyRules;
    /** Name of the tool that delivers a definition on demand. */
    readonly loadToolName: string;
}
/**
 * Tracks the frozen declaration head per agent and computes per-step projections
 * and pre-execute denials for DSH 0.4.1-alpha.1 native hooks.
 */
export declare class StableCatalogExecutor {
    private readonly ctx;
    private readonly agent;
    private readonly rules;
    private readonly options;
    private readonly state;
    private readonly host;
    /** 原生路由只更新已有顶层工具的定义，保持名单及顺序不变。 */
    private catalog;
    /** Names the head declares. */
    private readonly catalogNames;
    /** Definitions the current step admits, recorded by the last assembly. */
    private lastAdmitted;
    private noWiderSandbox;
    private stepCatalog;
    /** Strategy settled by the current step's assembly, so every reader agrees. */
    private stepStrategy;
    private stepRoute;
    /** Whether the missing-load-tool diagnostic was already reported. */
    private loadWarningReported;
    constructor(ctx: Context, agent: Agent, rules: ClassificationRules, options: ExecutorOptions, state: DisclosureStateHandle, host: HostBindings);
    /** Names the frozen head declares, plus every loaded tool on a declare route. */
    declaredNames(): ReadonlySet<string>;
    /** Definitions the current step admits, captured by the last assembly. */
    admittedDefinitions(): readonly ToolDefinition[];
    /** Model-facing projection shared by catalog, disclosures and load. */
    projectDefinition(definition: ToolDefinition): ToolSchemaLike;
    /**
     * inline 按当前准入生成完整顶层列表，确保新发现工具也获得原生声明。
     * 原生策略沿用已保存头部的名单；定义发生变化时就地替换，避免依赖同名追加。
     * declare 仍把已加载定义加入顶层，切回原生时按该已保存头部建立新基线。
     * @param tools - definitions this step admits, in registry order.
     * @returns the frozen model-facing catalog.
     */
    describe(tools: readonly ToolDefinition[]): {
        schemas: ToolSchemaLike[];
    };
    /**
     * 供 `tools/pre-execute` 校验：对需要按需加载的动态工具要求先调用 `tool_load`，
     * 对已声明但当前未准入的工具返回配置好的不可用原因。
     * @param name - tool name the model called.
     * @param admittedNames - tool names currently admitted for this agent.
     * @returns denial message string, or undefined to allow execution.
     */
    checkPreExecute(name: string, admittedNames: ReadonlySet<string>): string | undefined;
    /**
     * How this step's route receives dynamic tools.
     * @returns the recorded strategy, or the current route's before any assembly.
     */
    planStrategy(): ToolStrategy;
    /** 配置保存仅影响下次组装，发送时必须仍是本步捕获的原生路由。 */
    matchesResponsesRoute(request: {
        readonly provider: string;
        readonly model: string;
    }): boolean;
    /**
     * Capture the declaration head from the first assembly.
     * @param tools - definitions the first assembly admits.
     * @returns the frozen model-facing catalog.
     */
    private capture;
    /**
     * Append every loaded definition to the frozen head.
     * @param catalog - frozen declaration head.
     * @returns the head followed by the loaded definitions, in load order.
     */
    private withDeclared;
    /** Report once that a declare route cannot load anything because the load tool is absent from its frozen head. */
    private reportMissingLoadTool;
    /** Whether a dynamic tool must be loaded before it may run on this route. */
    private requiresLoad;
}
