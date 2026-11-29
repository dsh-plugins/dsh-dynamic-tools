import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_INLINE_MODELS, patternMatches, selectStrategy } from '../src/strategy.ts'

test('a wildcard pattern matches the whole identifier, ignoring case', () => {
  assert.equal(patternMatches('gpt*', 'gpt-6-astra'), true)
  assert.equal(patternMatches('gpt*', 'GPT-6-Luna'), true)
  assert.equal(patternMatches('gpt*', 'x-gpt-6'), false)
  assert.equal(patternMatches('*gpt*', 'x-gpt-6'), true)
  assert.equal(patternMatches('*', 'anything'), true)
})

test('a pattern treats regex metacharacters literally', () => {
  assert.equal(patternMatches('gpt-6.1*', 'gpt-6.1-sol'), true)
  assert.equal(patternMatches('gpt-6.1*', 'gpt-6x1-sol'), false)
  assert.equal(patternMatches('mclans-gpt', 'mclans-gpt'), true)
  assert.equal(patternMatches('mclans-gpt', 'mclansxgpt'), false)
})

test('an empty pattern matches only an empty identifier', () => {
  assert.equal(patternMatches('', ''), true)
  assert.equal(patternMatches('', 'gpt-6'), false)
})

test('a missing selection keeps the tail strategy', () => {
  assert.equal(selectStrategy(undefined, { models: ['*'], providers: [] }), 'tail')
})

test('an empty list matches everything on its own axis', () => {
  assert.equal(selectStrategy({ provider: 'p', model: 'm' }, { models: [], providers: [] }), 'declare')
  assert.equal(selectStrategy({ provider: 'p', model: 'm' }, { models: [], providers: ['p'] }), 'declare')
  assert.equal(selectStrategy({ provider: 'p', model: 'm' }, { models: ['m'], providers: [] }), 'declare')
})

test('a provider restricted to another route keeps the tail strategy', () => {
  const rules = { models: ['gpt*'], providers: ['mclans-gpt'] }
  assert.equal(selectStrategy({ provider: 'mclans-gpt', model: 'gpt-6-sol' }, rules), 'declare')
  assert.equal(selectStrategy({ provider: 'mclans', model: 'gpt-6-sol' }, rules), 'tail')
})

test('Kimi models use full inlining while explicit Responses routes keep priority', () => {
  const rules = { models: ['gpt*'], providers: [], inlineModels: DEFAULT_INLINE_MODELS, inlineProviders: [] }
  assert.equal(selectStrategy({ provider: 'kimi', model: 'k3.1-pro-highspeed' }, rules), 'inline')
  assert.equal(selectStrategy({ provider: 'kimi-coding', model: 'kimi-for-coding' }, rules), 'inline')
  assert.equal(selectStrategy({ provider: 'custom', model: 'vendor/k2-instruct' }, rules), 'inline')
  assert.equal(selectStrategy({ provider: 'custom', model: 'gpt-6.2' }, rules), 'declare')
  assert.equal(selectStrategy({ provider: 'custom', model: 'other' }, rules), 'tail')
  const responses = [{ provider: 'kimi', models: ['k3*'] }]
  assert.equal(selectStrategy({ provider: 'kimi', model: 'k3.1-pro' }, { ...rules, responses }), 'responses')
})

test('inline empty rules and provider restrictions keep their matching semantics', () => {
  const rules = { models: ['gpt*'], providers: [], inlineModels: DEFAULT_INLINE_MODELS, inlineProviders: [] }
  assert.equal(selectStrategy({ provider: 'custom', model: 'other' }, { ...rules, inlineModels: [] }), 'inline')
  const restricted = { ...rules, inlineProviders: ['kimi'] }
  assert.equal(selectStrategy({ provider: 'kimi', model: 'k3.1-pro' }, restricted), 'inline')
  assert.equal(selectStrategy({ provider: 'custom', model: 'k3.1-pro' }, restricted), 'tail')
  const responses = [{ provider: 'kimi', models: ['k3*'] }]
  const responsesOverrides = [{ provider: 'kimi', model: 'k3.1-pro', enabled: false }]
  assert.equal(selectStrategy({ provider: 'kimi', model: 'k3.1-pro' }, { ...rules, responses, responsesOverrides }), 'inline')
})
