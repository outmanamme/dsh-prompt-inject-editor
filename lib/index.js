/**
 * Host half of the system-prompt injection editor.
 *
 * Registers one prepend listener on `system-prompt/assemble`, lets every other
 * listener run (`next()`), then rewrites the resulting presentation according
 * to persisted per-scope rules: drop a section, replace its text, or append new
 * sections. Nothing is installed into the registry itself, so no section name
 * is shadowed and no duplicate registration can throw.
 *
 * @module dsh-prompt-inject-editor
 */

import { readFileSync } from 'node:fs'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const name = 'prompt-inject-editor'

/** Services this plugin needs before `apply` runs. */
export const inject = ['systemPrompt', 'webServer']

const ROUTE_PREFIX = '/api/prompt-inject'
// Section names the registry owns itself; the panel needs them to tell a
// complete-persona assembly apart from an ordinary one.
const PERSONA_PREFIX_SECTION = 'deployment:persona-prefix'
const STATE_FILE = 'prompt-inject-editor/state.json'

/** Default state written on first start. */
const EMPTY_STATE = { version: 1, rules: {} }

/** Resolve the harness home the same way the boot layer does. */
function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) return fromEnv.trim()
  return join(homedir(), '.dsh')
}

/** Absolute path of the persisted rule set. */
function statePath() {
  return join(dshHome(), STATE_FILE)
}

/**
 * One scope's rule set.
 * @typedef {object} ScopeRules
 * @property {Record<string, {enabled?: boolean, text?: string|null, order?: number|null}>} sections
 * @property {Record<string, {enabled?: boolean, text?: string|null}>} contexts
 */

/** Normalize one rule map, discarding shapes a malformed file may carry. */
function normalizeRules(input) {
  const out = {}
  if (input === null || typeof input !== 'object') return out
  for (const [scopeKey, value] of Object.entries(input)) {
    if (value === null || typeof value !== 'object') continue
    const sections = {}
    const contexts = {}
    const readSide = (source, target) => {
      if (source === null || typeof source !== 'object') return
      for (const [sectionName, rule] of Object.entries(source)) {
        if (rule === null || typeof rule !== 'object') continue
        const next = {}
        if (typeof rule.enabled === 'boolean') next.enabled = rule.enabled
        if (typeof rule.text === 'string') next.text = rule.text
        if (typeof rule.order === 'number' && Number.isFinite(rule.order)) next.order = rule.order
        if (Object.keys(next).length > 0) target[sectionName] = next
      }
    }
    readSide(value.sections, sections)
    readSide(value.contexts, contexts)
    if (Object.keys(sections).length > 0 || Object.keys(contexts).length > 0) {
      out[scopeKey] = { sections, contexts }
    }
  }
  return out
}

/** Read persisted rules, falling back to an empty set on a missing or broken file. */
function readState() {
  try {
    const parsed = JSON.parse(readFileSync(statePath(), 'utf8'))
    return { version: 1, rules: normalizeRules(parsed?.rules) }
  } catch {
    return { ...EMPTY_STATE, rules: {} }
  }
}

/** Write rules atomically so a crash never leaves a half-written file. */
async function writeState(rules) {
  const path = statePath()
  await mkdir(dirname(path), { recursive: true })
  const tmp = `${path}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify({ version: 1, rules }, null, 2), 'utf8')
  await rename(tmp, path)
}

/** The scope key a rule map is stored under. */
function scopeKeyOf(scope) {
  return typeof scope === 'string' && scope.length > 0 ? scope : 'global'
}

/**
 * Apply disabled/replaced/appended rules to one section list.
 * @param sections - assembled sections after every other listener ran.
 * @param rules - the section half of one scope's rules.
 * @returns the rewritten sections in their original order.
 */
function applySectionRules(sections, rules) {
  const out = []
  for (const section of sections) {
    const rule = rules[section.name]
    if (rule === undefined) {
      out.push(section)
      continue
    }
    if (rule.enabled === false) continue
    const text = typeof rule.text === 'string' ? rule.text : section.text
    // A replaced text is user input: it must never be interpolated, or a stray
    // `{{name}}` raises `unknown prompt variable` and fails the whole request.
    const replaced = typeof rule.text === 'string'
    out.push({
      name: section.name,
      text,
      ...replaced ? { interpolate: false } : section.interpolate === undefined ? {} : { interpolate: section.interpolate },
    })
  }
  return out
}

/** Apply disabled/replaced rules to one context list. */
function applyContextRules(contexts, rules) {
  const out = []
  for (const context of contexts) {
    const rule = rules[context.name]
    if (rule === undefined) {
      out.push(context)
      continue
    }
    if (rule.enabled === false) continue
    const replaced = typeof rule.text === 'string'
    out.push({
      name: context.name,
      text: replaced ? rule.text : context.text,
      ...replaced ? { interpolate: false } : context.interpolate === undefined ? {} : { interpolate: context.interpolate },
    })
  }
  return out
}

/** Read a JSON body up to a size a browser panel legitimately sends. */
function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > 4 * 1024 * 1024) {
        reject(new Error('request body too large'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch (error) {
        reject(error)
      }
    })
    request.on('error', reject)
  })
}

/** Reject a state-changing call that a foreign site initiated. */
function crossSite(request) {
  const site = request.headers['sec-fetch-site']
  return typeof site === 'string' && site === 'cross-site'
}

/**
 * Mount the editor: load rules, listen on the assembly waterfall, and serve
 * the panel's read/write endpoints.
 * @param ctx - host plugin context.
 */
export function apply(ctx) {
  let rules = readState().rules

  const rulesFor = (scope) => rules[scopeKeyOf(scope)] ?? { sections: {}, contexts: {} }

  // Prepend so this listener sees the presentation last: every other listener,
  // including other injectors, has already run by the time `next()` resolves.
  ctx.effect(() => ctx.on('system-prompt/assemble', async (assembly, context, next) => {
    const presented = await next()
    const scopeRules = rulesFor(context?.scope)
    return {
      ...presented,
      sections: applySectionRules(presented.sections, scopeRules.sections),
      contexts: applyContextRules(presented.contexts, scopeRules.contexts),
    }
  }, { global: true, prepend: true }), 'prompt-inject-editor: assembly rewrite')

  const sendJson = (response, status, value) => {
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    response.end(JSON.stringify(value))
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_PREFIX}/state`,
    handler: async (request, response) => {
      if (request.method === 'GET' || request.method === 'HEAD') {
        sendJson(response, 200, { rules, path: statePath() })
        return
      }
      if (request.method !== 'POST') {
        sendJson(response, 405, { error: 'method not allowed' })
        return
      }
      if (crossSite(request)) {
        sendJson(response, 403, { error: 'cross-site request rejected' })
        return
      }
      try {
        const body = await readJsonBody(request)
        rules = normalizeRules(body?.rules)
        await writeState(rules)
        sendJson(response, 200, { rules })
      } catch (error) {
        sendJson(response, 400, { error: String(error?.message ?? error) })
      }
    },
  }), `prompt-inject-editor: ${ROUTE_PREFIX}/state`)

  // Live inventory: every section and context the running composition actually
  // contributes, so the panel lists names nobody has to guess.
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${ROUTE_PREFIX}/inventory`,
    handler: async (request, response) => {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { error: 'method not allowed' })
        return
      }
      try {
        const assembly = await ctx.systemPrompt.assemble({})
        // `assemble()` silently replaces every section with the single complete
        // section right before returning, so a lone `deployment:persona-prefix`
        // here is the fingerprint of a complete persona, not a normal assembly.
        const persona = assembly.sections.length === 1
          && assembly.sections[0].name === PERSONA_PREFIX_SECTION
        sendJson(response, 200, {
          scope: 'global',
          complete: persona ? PERSONA_PREFIX_SECTION : null,
          sections: assembly.sections.map(({ name: sectionName, text }) => ({ name: sectionName, text })),
          contexts: assembly.contexts.map(({ name: contextName, text }) => ({ name: contextName, text })),
          variables: Object.keys(assembly.variables).sort(),
        })
      } catch (error) {
        sendJson(response, 500, { error: String(error?.message ?? error) })
      }
    },
  }), `prompt-inject-editor: ${ROUTE_PREFIX}/inventory`)
}

export default { name, inject, apply }
