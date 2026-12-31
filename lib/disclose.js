import { oversizedNames, planDisclosure } from "./disclosure.js";
import { renderDisclosure } from "./render.js";
/** 其它 pre-step 处理完成后生成待提交消息，异常沿宿主失败管线报告。 */
export function registerDisclosure(ctx, options) {
    const reported = new WeakMap();
    const report = (agent, key, emit) => {
        const keys = reported.get(agent) ?? new Set();
        if (keys.has(key)) {
            return;
        }
        reported.set(agent, keys.add(key));
        emit();
    };
    ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
        const decision = await next();
        if (decision.kind === 'reject' || signal.aborted) {
            return decision;
        }
        options.prepareStep?.(agent);
        const admitted = options.admitted(agent);
        if (!admitted) {
            return decision;
        }
        const strategy = options.strategy(agent) ?? 'tail';
        // `inline` 已将全部准入工具放入顶层声明；`responses` 复用 DSH 0.4.1-alpha.1 原生 ToolHistory 机制。
        if (strategy === 'inline' || strategy === 'responses') {
            return decision;
        }
        const catalog = options.catalogNames(agent);
        const all = admitted.map(definition => options.project?.(agent, definition) ?? options.host.projectToolSchema(definition, true));
        const candidates = all.filter(schema => !catalog.has(schema.name));
        const state = options.history.read(agent, strategy);
        const limits = strategy === 'declare' || options.requireLoad ? { ...options.limits, mode: 'names' } : options.limits;
        for (const name of state.damaged) {
            report(agent, `damaged:${name}`, () => ctx.logger.warn('dsh-dynamic-tools: 定义 %s 损坏，将重新披露', name));
        }
        const oversized = oversizedNames(candidates, limits);
        for (const name of oversized) {
            report(agent, `oversized:${name}`, () => ctx.logger.warn('dsh-dynamic-tools: %s 超过声明大小限制，tool_load 将报告 tooLarge', name));
        }
        const available = new Set(candidates.map(schema => schema.name));
        const removed = options.announceRemovals ? [...state.disclosed.keys()].filter(name => !available.has(name) && !catalog.has(name)) : [];
        const messages = planDisclosure(candidates, removed, state, limits).map(batch => options.host.createUserMessage({
            content: [{ type: 'text', text: renderDisclosure(batch, strategy) }],
            source: { kind: options.sourceKind, form: 'catalog' },
        }));
        return messages.length ? { ...decision, messages: [...decision.messages, ...messages] } : decision;
    });
}
