import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Context } from '@deepseek-ai/cordis'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { StableCatalogExecutor } from '../lib/executor.js'
import type { HostBindings } from '../src/host.ts'
import { DEFAULT_INLINE_MODELS } from '../src/strategy.ts'

function tool(name: string, description = name): ToolDefinition {
  return { name, description, parameters: { type: 'object', properties: {} } } as unknown as ToolDefinition
}

test('inline 首步及后续步骤都按当前准入生成完整顶层工具列表', () => {
  const selection = { provider: 'kimi', model: 'k3.1-pro-highspeed' }
  const agent = { model: { current: () => selection } } as unknown as Agent
  const host = { projectToolSchema: (value: unknown) => value, deepFreeze: Object.freeze } as unknown as HostBindings
  const state = { definitions: () => new Map(), disclosed: () => new Map(), loaded: () => new Set() }
  const executor = new StableCatalogExecutor({} as Context, agent, {
    dynamicNames: ['exit_plan_mode'],
    dynamicPrefixes: ['mcp__'],
    inlineNames: ['tool_load'],
  }, {
    requireLoad: false,
    maxParallelCalls: 1,
    unavailableReasons: {},
    loadToolName: 'tool_load',
    strategyRules: { models: ['gpt*'], providers: [], inlineModels: DEFAULT_INLINE_MODELS, inlineProviders: [] },
  }, state, host)

  const initial = executor.describe([tool('tool_load'), tool('exit_plan_mode'), tool('read')]).schemas
  assert.deepEqual(initial.map(schema => schema.name), ['tool_load', 'exit_plan_mode', 'read'])
  assert.equal(executor.planStrategy(), 'inline')
  assert.equal(executor.declaredNames().has('exit_plan_mode'), true)

  const updated = executor.describe([
    tool('tool_load'),
    tool('exit_plan_mode', '更新后的计划提交工具'),
    tool('mcp__docs__search'),
  ]).schemas
  assert.deepEqual(updated.map(schema => schema.name), ['tool_load', 'exit_plan_mode', 'mcp__docs__search'])
  assert.equal(updated[1]?.description, '更新后的计划提交工具')
  assert.equal(executor.declaredNames().has('mcp__docs__search'), true)
  assert.equal(executor.declaredNames().has('read'), false)
})
