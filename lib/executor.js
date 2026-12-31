/** 保持声明基线稳定，按策略投影顶层工具列表，并为 `tools/pre-execute` 提供准入与按需加载校验。 */
import { classifyTool, extendCatalog, toolSignature, } from "./catalog.js";
import { hasNoWiderSandbox, projectSandboxSchema, projectSavedSandboxSchema } from "./sandbox-schema.js";
import { loadFirstReason, unavailableReason } from "./render.js";
import { selectStrategy } from "./strategy.js";
/**
 * Tracks the frozen declaration head per agent and computes per-step projections
 * and pre-execute denials for DSH 0.4.1-alpha.1 native hooks.
 */
export class StableCatalogExecutor {
    ctx;
    agent;
    rules;
    options;
    state;
    host;
    /** 原生路由只更新已有顶层工具的定义，保持名单及顺序不变。 */
    catalog;
    /** Names the head declares. */
    catalogNames = new Set();
    /** Definitions the current step admits, recorded by the last assembly. */
    lastAdmitted = [];
    noWiderSandbox = false;
    stepCatalog = [];
    /** Strategy settled by the current step's assembly, so every reader agrees. */
    stepStrategy;
    stepRoute;
    /** Whether the missing-load-tool diagnostic was already reported. */
    loadWarningReported = false;
    constructor(ctx, agent, rules, options, state, host) {
        this.ctx = ctx;
        this.agent = agent;
        this.rules = rules;
        this.options = options;
        this.state = state;
        this.host = host;
    }
    /** Names the frozen head declares, plus every loaded tool on a declare route. */
    declaredNames() {
        if (this.planStrategy() !== 'declare') {
            return this.catalogNames;
        }
        const names = new Set(this.catalogNames);
        for (const name of this.state.definitions().keys()) {
            names.add(name);
        }
        return names;
    }
    /** Definitions the current step admits, captured by the last assembly. */
    admittedDefinitions() {
        return this.lastAdmitted;
    }
    /** Model-facing projection shared by catalog, disclosures and load. */
    projectDefinition(definition) {
        return projectSandboxSchema(this.host.projectToolSchema(definition, true), this.noWiderSandbox);
    }
    /**
     * inline 按当前准入生成完整顶层列表，确保新发现工具也获得原生声明。
     * 原生策略沿用已保存头部的名单；定义发生变化时就地替换，避免依赖同名追加。
     * declare 仍把已加载定义加入顶层，切回原生时按该已保存头部建立新基线。
     * @param tools - definitions this step admits, in registry order.
     * @returns the frozen model-facing catalog.
     */
    describe(tools) {
        this.lastAdmitted = tools;
        this.noWiderSandbox = hasNoWiderSandbox(this.agent);
        const previousStrategy = this.stepStrategy;
        const selection = this.agent.model.current();
        this.stepRoute = selection === undefined ? undefined : { provider: selection.provider, model: selection.model };
        this.stepStrategy = selectStrategy(selection, this.options.strategyRules);
        if (this.stepStrategy === 'inline') {
            const catalog = Object.freeze(tools.map(definition => this.host.deepFreeze(this.projectDefinition(definition))));
            this.catalog = catalog;
            this.catalogNames.clear();
            for (const schema of catalog) {
                this.catalogNames.add(schema.name);
            }
            this.stepCatalog = catalog;
            return { schemas: [...catalog] };
        }
        const header = this.stepStrategy === 'responses' ? this.agent.session.requestHeader() : undefined;
        if (header !== undefined && previousStrategy !== 'responses') {
            const recorded = header.tools ?? [];
            this.catalog = this.host.deepFreeze(structuredClone(recorded));
            this.catalogNames.clear();
            for (const schema of recorded) {
                this.catalogNames.add(schema.name);
            }
        }
        const live = new Map(tools.map(tool => [tool.name, tool]));
        // 重试或被拒绝的 pre-step 未必提交了上次组装，已保存的头部仍是基线。
        const baseline = header !== undefined && previousStrategy === 'responses'
            ? header.tools ?? []
            : this.catalog ?? this.capture(tools);
        const catalog = baseline.map(schema => {
            const definition = live.get(schema.name);
            if (this.stepStrategy !== 'responses') {
                const current = definition && this.host.projectToolSchema(definition, true);
                return projectSavedSandboxSchema(schema, current, this.noWiderSandbox);
            }
            if (!definition) {
                return schema;
            }
            const current = this.projectDefinition(definition);
            return toolSignature(schema) === toolSignature(current) ? schema : this.host.deepFreeze(current);
        });
        if (this.stepStrategy === 'responses') {
            this.catalog = Object.freeze(catalog);
        }
        this.stepCatalog = catalog;
        if (this.stepStrategy !== 'declare') {
            return { schemas: [...catalog] };
        }
        this.reportMissingLoadTool();
        return { schemas: this.withDeclared(catalog) };
    }
    /**
     * 供 `tools/pre-execute` 校验：对需要按需加载的动态工具要求先调用 `tool_load`，
     * 对已声明但当前未准入的工具返回配置好的不可用原因。
     * @param name - tool name the model called.
     * @param admittedNames - tool names currently admitted for this agent.
     * @returns denial message string, or undefined to allow execution.
     */
    checkPreExecute(name, admittedNames) {
        const strategy = this.planStrategy();
        if (strategy === 'inline') {
            return undefined;
        }
        if (admittedNames.has(name)) {
            if (strategy === 'responses') {
                const current = this.lastAdmitted.find(definition => definition.name === name);
                const declared = this.stepCatalog.find(schema => schema.name === name) ?? this.state.definitions().get(name);
                const currentSchema = current && this.projectDefinition(current);
                if (currentSchema && declared && toolSignature(currentSchema) !== toolSignature(declared)) {
                    return loadFirstReason(name);
                }
                return undefined;
            }
            if (this.catalogNames.has(name) || !this.requiresLoad()) {
                return undefined;
            }
            return this.state.loaded().has(name) ? undefined : loadFirstReason(name);
        }
        if (!this.catalogNames.has(name) && !this.state.disclosed().has(name)
            && !(strategy === 'responses' && this.state.definitions().has(name))) {
            return undefined;
        }
        return unavailableReason(name, this.options.unavailableReasons[name]);
    }
    /**
     * How this step's route receives dynamic tools.
     * @returns the recorded strategy, or the current route's before any assembly.
     */
    planStrategy() {
        return this.stepStrategy ?? selectStrategy(this.agent.model.current(), this.options.strategyRules);
    }
    /** 配置保存仅影响下次组装，发送时必须仍是本步捕获的原生路由。 */
    matchesResponsesRoute(request) {
        return this.stepStrategy === 'responses' && this.stepRoute?.provider === request.provider && this.stepRoute?.model === request.model;
    }
    /**
     * Capture the declaration head from the first assembly.
     * @param tools - definitions the first assembly admits.
     * @returns the frozen model-facing catalog.
     */
    capture(tools) {
        const catalog = Object.freeze(tools
            .filter(definition => classifyTool(definition.name, this.rules) === 'inline')
            .map(definition => this.host.deepFreeze(this.projectDefinition(definition))));
        this.catalog = catalog;
        for (const schema of catalog) {
            this.catalogNames.add(schema.name);
        }
        return catalog;
    }
    /**
     * Append every loaded definition to the frozen head.
     * @param catalog - frozen declaration head.
     * @returns the head followed by the loaded definitions, in load order.
     */
    withDeclared(catalog) {
        const live = new Map(this.lastAdmitted.map(definition => [definition.name, definition]));
        const declared = [];
        for (const [name, recorded] of this.state.definitions()) {
            if (this.catalogNames.has(name)) {
                continue;
            }
            const current = live.get(name);
            declared.push(Object.freeze(current === undefined ? projectSandboxSchema(recorded, this.noWiderSandbox) : this.projectDefinition(current)));
        }
        return extendCatalog(catalog, declared);
    }
    /** Report once that a declare route cannot load anything because the load tool is absent from its frozen head. */
    reportMissingLoadTool() {
        if (this.loadWarningReported || this.catalogNames.has(this.options.loadToolName)) {
            return;
        }
        this.loadWarningReported = true;
        this.ctx.logger.warn('dsh-dynamic-tools: agent "%s" declares loaded tools in its tool list, but "%s" is absent from its frozen head; dynamic tools cannot be loaded in this session', this.agent.id, this.options.loadToolName);
    }
    /** Whether a dynamic tool must be loaded before it may run on this route. */
    requiresLoad() {
        return this.options.requireLoad || this.planStrategy() === 'declare';
    }
}
