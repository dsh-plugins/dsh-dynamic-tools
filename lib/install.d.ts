/**
 * Per-Agent registration of the frozen-catalog controller.
 *
 * DSH 0.4.1-alpha.1 removed `ToolsService.setExecutor`; interception now runs
 * through `agent/pre-step`, `llm/stream`, and `tools/pre-execute`.
 *
 * @module dsh-dynamic-tools/install
 */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ClassificationRules } from './catalog.ts';
import { StableCatalogExecutor, type ExecutorOptions } from './executor.ts';
import type { DisclosureHistory } from './history.ts';
import type { HostBindings } from './host.ts';
import type { SourceKind } from './source.ts';
/** Settings shared by every installed agent. */
export interface InstallOptions {
    readonly host: HostBindings;
    readonly history: DisclosureHistory;
    /** Message source kind owned by this plugin. */
    readonly sourceKind: SourceKind;
    /** Classification rules for the frozen head. */
    readonly rules: ClassificationRules;
    /** Execution settings. */
    readonly executor: ExecutorOptions;
    /** Preset ids this plugin leaves alone. */
    readonly skipPresets: readonly string[];
    /** Executors by agent, shared with the pre-step, stream, and pre-execute listeners. */
    readonly executors: WeakMap<Agent, StableCatalogExecutor>;
    /** Agents already reported, so each diagnostic appears once. */
    readonly reported: WeakSet<Agent>;
}
/**
 * Register the frozen-catalog controller for one agent.
 * @param ctx - plugin context that owns the cleanup effect.
 * @param agent - agent to track.
 * @param options - installation settings.
 * @param release - disposer registry, so agent disposal can release the controller.
 */
export declare function installAgent(ctx: Context, agent: Agent, options: InstallOptions, release: WeakMap<Agent, () => void>): void;
