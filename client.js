// dsh-prompt-inject-editor — client bundle.
// Hand-written closure factory: the shell's module table serves `react`, and the
// plugin reaches the host through its own /api/prompt-inject routes.
window.__ModuleLoader__.load({
  id: 'dsh-prompt-inject-editor',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useMemo, useRef } = React

    const NS = 'promptInjectEditor'
    const PANEL_ID = 'prompt-inject-editor'
    const BASE = '/api/prompt-inject'

    const zh = {
      'panel.label': '提示词注入',
      'page.title': '系统提示词注入',
      'page.subtitle': '查看、编辑、禁用任意插件（含 DSH 核心）写入 system-prompt 的每一段。',
      'page.refresh': '重新采集',
      'page.save': '保存并生效',
      'page.saving': '保存中…',
      'page.saved': '已保存，下一次装配立即生效',
      'page.failed': '保存失败',
      'page.scope': '作用域',
      'page.scope.global': '全局（所有 agent）',
      'page.scope.hint': '规则按作用域保存：全局规则作用于每一次装配，子 agent 作用域可用同名键覆盖。',
      'page.search': '按名字过滤…',
      'page.sections': '提示词段（sections）',
      'page.contexts': '运行期上下文（contexts）',
      'page.empty': '没有采集到条目。先点“重新采集”。',
      'page.state': '状态',
      'page.on': '启用',
      'page.off': '已禁用',
      'page.edit': '改写文本',
      'page.revert': '还原原文',
      'page.dirty': '有未保存的改动',
      'page.clean': '与磁盘一致',
      'page.chars': '字符',
      'page.order': '序号',
      'page.file': '规则文件',
      'page.original': '当前生效文本',
      'page.replaced': '改写后的文本',
      'page.placeholder': '留空表示保持原文；填写则整段替换，且不再做变量插值。',
      'page.warn.complete': '这一段是 complete 段：装配结束时会强制以其原文作为唯一提示词，改写无效。',
      'page.only.marked': '只看已改动的',
    }
    const en = {
      'panel.label': 'Prompt inject',
      'page.title': 'System prompt injection',
      'page.subtitle': 'Inspect, edit, and disable every section any plugin — DSH core included — writes into the system prompt.',
      'page.refresh': 'Recollect',
      'page.save': 'Save and apply',
      'page.saving': 'Saving…',
      'page.saved': 'Saved; applies on the next assembly',
      'page.failed': 'Save failed',
      'page.scope': 'Scope',
      'page.scope.global': 'Global (every agent)',
      'page.scope.hint': 'Rules are stored per scope: global rules touch every assembly, and a child-agent scope overrides the same key.',
      'page.search': 'Filter by name…',
      'page.sections': 'Prompt sections',
      'page.contexts': 'Runtime contexts',
      'page.empty': 'Nothing collected yet. Press “Recollect”.',
      'page.state': 'State',
      'page.on': 'Enabled',
      'page.off': 'Disabled',
      'page.edit': 'Rewrite text',
      'page.revert': 'Revert to original',
      'page.dirty': 'Unsaved changes',
      'page.clean': 'In sync with disk',
      'page.chars': 'chars',
      'page.order': 'order',
      'page.file': 'Rule file',
      'page.original': 'Currently applied text',
      'page.replaced': 'Rewritten text',
      'page.placeholder': 'Leave empty to keep the original; any text replaces the whole section, without variable interpolation.',
      'page.warn.complete': 'This is the complete section: assembly restores its own text as the only prompt section, so rewrites have no effect.',
      'page.only.marked': 'Only changed',
    }

    const css = {
      root: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, gap: '10px',
        padding: '16px 20px', boxSizing: 'border-box', overflow: 'hidden', fontSize: '13px' },
      head: { display: 'flex', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' },
      title: { margin: 0, fontSize: '16px', fontWeight: 600 },
      subtitle: { margin: '4px 0 0', opacity: 0.65, fontSize: '12px', maxWidth: '70ch', lineHeight: 1.5 },
      toolbar: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
      grow: { flex: '1 1 auto' },
      btn: { padding: '5px 12px', borderRadius: '7px', border: '1px solid rgba(127,127,127,.45)',
        background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: '12px' },
      btnPrimary: { padding: '5px 12px', borderRadius: '7px', border: '1px solid transparent',
        background: 'rgba(90,140,255,.9)', color: '#fff', cursor: 'pointer', fontSize: '12px', fontWeight: 600 },
      input: { padding: '5px 9px', borderRadius: '7px', border: '1px solid rgba(127,127,127,.45)',
        background: 'transparent', color: 'inherit', fontSize: '12px', minWidth: '180px' },
      note: { fontSize: '11px', opacity: 0.6, lineHeight: 1.5 },
      badge: { fontSize: '10px', padding: '1px 6px', borderRadius: '999px',
        border: '1px solid rgba(127,127,127,.5)', opacity: 0.8 },
      warn: { fontSize: '11px', color: '#e0a030' },
      list: { flex: '1 1 auto', minHeight: 0, overflow: 'auto', display: 'flex',
        flexDirection: 'column', gap: '8px', paddingRight: '4px' },
      group: { display: 'flex', flexDirection: 'column', gap: '6px' },
      groupTitle: { fontSize: '11px', letterSpacing: '.06em', textTransform: 'uppercase', opacity: 0.55 },
      row: { border: '1px solid rgba(127,127,127,.28)', borderRadius: '9px', padding: '8px 10px',
        display: 'flex', flexDirection: 'column', gap: '6px' },
      rowHead: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
      name: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '12px' },
      area: { width: '100%', boxSizing: 'border-box', minHeight: '84px', resize: 'vertical',
        padding: '8px', borderRadius: '7px', border: '1px solid rgba(127,127,127,.4)',
        background: 'rgba(127,127,127,.06)', color: 'inherit',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '11.5px', lineHeight: 1.5 },
      pre: { margin: 0, padding: '8px', borderRadius: '7px', background: 'rgba(127,127,127,.06)',
        maxHeight: '160px', overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '11.5px', lineHeight: 1.5 },
      off: { opacity: 0.45 },
      error: { fontSize: '11.5px', color: '#e05a5a' },
    }

    /** Fetch JSON from one of this plugin's host routes. */
    async function api(path, init) {
      const response = await fetch(BASE + path, Object.assign({
        cache: 'no-store', credentials: 'same-origin',
      }, init || {}))
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body && body.error ? body.error : 'HTTP ' + response.status)
      return body
    }

    /** Icon: the section list with a rewrite marker. */
    function SidebarIcon({ size = 16 } = {}) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, 'aria-hidden': true,
      },
      h('path', { d: 'M4 6h10M4 12h16M4 18h7' }),
      h('path', { d: 'M17 15l3 3-3 3' }))
    }

    /** The editor page. */
    function Page(props) {
      const t = (key) => (props && props.t ? props.t(key) : zh[key] || en[key] || key)
      const [inventory, setInventory] = useState(null)
      const [rules, setRules] = useState({})
      const [savedRules, setSavedRules] = useState({})
      const [rulePath, setRulePath] = useState('')
      const [scope, setScope] = useState('global')
      const [query, setQuery] = useState('')
      const [onlyMarked, setOnlyMarked] = useState(false)
      const [busy, setBusy] = useState(false)
      const [status, setStatus] = useState(null)
      const [error, setError] = useState('')
      const firstLoad = useRef(true)

      const load = useCallback(async () => {
        setError('')
        try {
          const [state, nextInventory] = await Promise.all([api('/state'), api('/inventory')])
          setRulePath(state.path || '')
          if (firstLoad.current) {
            setRules(state.rules || {})
            setSavedRules(state.rules || {})
            firstLoad.current = false
          } else {
            setSavedRules(state.rules || {})
          }
          setInventory(nextInventory)
        } catch (caught) {
          setError(String(caught.message || caught))
        }
      }, [])

      useEffect(() => { load() }, [load])

      const scopedRules = rules[scope] || { sections: {}, contexts: {} }
      const dirty = useMemo(() => JSON.stringify(rules) !== JSON.stringify(savedRules), [rules, savedRules])

      const setRule = (kind, name, patch) => {
        setRules((current) => {
          const scopeRulesNext = Object.assign({ sections: {}, contexts: {} }, current[scope] || {})
          const side = Object.assign({}, scopeRulesNext[kind])
          const next = Object.assign({}, side[name] || {}, patch)
          // Drop keys that mean "no opinion" so the stored file stays minimal.
          if (next.text === '') delete next.text
          if (next.enabled === true) delete next.enabled
          if (Object.keys(next).length === 0) delete side[name]
          else side[name] = next
          const merged = Object.assign({}, scopeRulesNext, { [kind]: side })
          const nextRules = Object.assign({}, current)
          if (Object.keys(merged.sections).length === 0 && Object.keys(merged.contexts).length === 0) delete nextRules[scope]
          else nextRules[scope] = merged
          return nextRules
        })
        setStatus(null)
      }

      const save = async () => {
        setBusy(true)
        setStatus(null)
        setError('')
        try {
          const result = await api('/state', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ rules }),
          })
          setRules(result.rules || {})
          setSavedRules(result.rules || {})
          setStatus('saved')
          await load()
        } catch (caught) {
          setError(String(caught.message || caught))
        } finally {
          setBusy(false)
        }
      }

      const matches = (name) => query.trim().length === 0 || name.toLowerCase().includes(query.trim().toLowerCase())
      const isMarked = (entry) => {
        const rule = (scopedRules.sections && scopedRules.sections[entry.name])
          || (scopedRules.contexts && scopedRules.contexts[entry.name])
        return rule !== undefined
      }

      const renderList = (kind, entries, title) => {
        const visible = (entries || []).filter((entry) => matches(entry.name) && (!onlyMarked || isMarked(entry)))
        if (visible.length === 0) return null
        return h('div', { style: css.group },
          h('div', { style: css.groupTitle }, title + ' · ' + visible.length),
          visible.map((entry) => {
            const rule = (scopedRules[kind] && scopedRules[kind][entry.name]) || {}
            const disabled = rule.enabled === false
            const rewritten = typeof rule.text === 'string'
            const complete = kind === 'sections' && !!inventory && inventory.complete === entry.name
            return h('div', { key: kind + ':' + entry.name, style: Object.assign({}, css.row, disabled ? css.off : {}) },
              h('div', { style: css.rowHead },
                h('span', { style: css.name }, entry.name),
                h('span', { style: css.badge }, (entry.text || '').length + ' ' + t('page.chars')),
                disabled ? h('span', { style: css.badge }, t('page.off')) : null,
                rewritten ? h('span', { style: css.badge }, 'rewritten') : null,
                h('span', { style: css.grow }),
                h('button', {
                  type: 'button',
                  style: css.btn,
                  onClick: () => setRule(kind, entry.name, { enabled: disabled ? true : false }),
                }, disabled ? t('page.on') : t('page.off')),
                h('button', {
                  type: 'button',
                  style: css.btn,
                  onClick: () => setRule(kind, entry.name, { text: rewritten ? '' : (entry.text || '') }),
                }, rewritten ? t('page.revert') : t('page.edit'))),
              h('details', null,
                h('summary', { style: css.note }, t('page.original')),
                h('pre', { style: css.pre }, entry.text || '')),
              complete && !disabled ? h('div', { style: css.warn }, t('page.warn.complete')) : null,
              rewritten
                ? h('textarea', {
                  style: css.area,
                  value: rule.text || '',
                  placeholder: t('page.placeholder'),
                  onChange: (event) => setRule(kind, entry.name, { text: event.target.value }),
                })
                : null)
          }))
      }

      const sections = (inventory && inventory.sections) || []
      const contexts = (inventory && inventory.contexts) || []

      return h('div', { style: css.root },
        h('div', { style: css.head },
          h('div', { style: css.grow },
            h('h1', { style: css.title }, t('page.title')),
            h('p', { style: css.subtitle }, t('page.subtitle'))),
          h('div', { style: css.toolbar },
            h('input', {
              style: css.input, value: query, placeholder: t('page.search'),
              onChange: (event) => setQuery(event.target.value), 'aria-label': t('page.search'),
            }),
            h('label', { style: css.note },
              h('input', {
                type: 'checkbox', checked: onlyMarked,
                onChange: (event) => setOnlyMarked(event.target.checked),
              }), ' ', t('page.only.marked')),
            h('button', { type: 'button', style: css.btn, onClick: load }, t('page.refresh')),
            h('button', {
              type: 'button',
              style: Object.assign({}, css.btnPrimary, busy || !dirty ? { opacity: 0.5, cursor: 'default' } : {}),
              disabled: busy || !dirty,
              onClick: save,
            }, busy ? t('page.saving') : t('page.save')))),
        h('div', { style: css.toolbar },
          h('span', { style: css.note }, t('page.scope') + ':'),
          h('select', {
            style: css.input, value: scope, onChange: (event) => setScope(event.target.value),
          }, (inventory && inventory.scope ? [inventory.scope] : ['global']).concat(
            Object.keys(rules).filter((key) => key !== 'global'),
          ).filter((value, index, all) => all.indexOf(value) === index).map((value) =>
            h('option', { key: value, value }, value === 'global' ? t('page.scope.global') : value))),
          h('span', { style: css.note }, dirty ? t('page.dirty') : t('page.clean')),
          status === 'saved' ? h('span', { style: css.note }, t('page.saved')) : null,
          rulePath ? h('span', { style: css.note }, t('page.file') + ': ' + rulePath) : null),
        error ? h('div', { style: css.error }, t('page.failed') + ': ' + error) : null,
        inventory === null && error === ''
          ? h('div', { style: css.note }, t('page.saving'))
          : h('div', { style: css.list },
            sections.length === 0 && contexts.length === 0
              ? h('div', { style: css.note }, t('page.empty'))
              : null,
            renderList('sections', sections, t('page.sections')),
            renderList('contexts', contexts, t('page.contexts'))))
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'prompt-inject-editor: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, inject: () => ({ t }),
        }, Page))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 40,
          label: () => t('panel.label'), locale: NS,
        }, SidebarIcon))
      },
    }
  },
})
