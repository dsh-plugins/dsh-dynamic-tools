/**
 * Per-Agent registration of the frozen-catalog controller.
 *
 * DSH 0.4.1-alpha.1 removed `ToolsService.setExecutor`; interception now runs
 * through `agent/pre-step`, `llm/stream`, and `tools/pre-execute`.
 *
 * @module dsh-dynamic-tools/install
 */
import { StableCatalogExecutor } from "./executor.js";
/** Read the preset id an agent runs under, when a registry is composed. */
function presetOf(ctx, agent) {
    const registry = ctx.get('agentPresets');
    if (registry === undefined) {
        return undefined;
    }
    return registry.presetForSession(agent.session) ?? undefined;
}
/**
 * Register the frozen-catalog controller for one agent.
 * @param ctx - plugin context that owns the cleanup effect.
 * @param agent - agent to track.
 * @param options - installation settings.
 * @param release - disposer registry, so agent disposal can release the controller.
 */
export function installAgent(ctx, agent, options, release) {
    if (options.executors.has(agent)) {
        return;
    }
    const preset = presetOf(ctx, agent);
    if (preset !== undefined && options.skipPresets.includes(preset)) {
        if (!options.reported.has(agent)) {
            options.reported.add(agent);
            ctx.logger.info('dsh-dynamic-tools: leaving preset "%s" alone; tool declarations stay as composed', preset);
        }
        return;
    }
    const holder = {
        disclosed: () => options.history.read(agent, executor.planStrategy()).disclosed,
        loaded: () => options.history.read(agent, executor.planStrategy()).loaded,
        definitions: () => options.history.read(agent, executor.planStrategy()).definitions,
    };
    const executor = new StableCatalogExecutor(ctx, agent, options.rules, options.executor, holder, options.host);
    const dispose = ctx.effect(() => {
        options.executors.set(agent, executor);
        return () => {
            options.executors.delete(agent);
        };
    }, 'dsh-dynamic-tools: register frozen-catalog controller');
    let released = false;
    release.set(agent, () => {
        if (released) {
            return;
        }
        released = true;
        release.delete(agent);
        dispose();
    });
}
