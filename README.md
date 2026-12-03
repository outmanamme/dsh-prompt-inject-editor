# dsh-prompt-inject-editor

A sidebar panel that lists every section and runtime context the running DSH
composition writes into the system prompt — core plugins included — and lets you
disable, rewrite, or reorder them without editing any plugin source.

## What it does

The plugin registers one `system-prompt/assemble` waterfall listener with
`{ global: true, prepend: true }`. It resolves `next()` first, so every other
contributor — including other injectors such as `dsh-purge` — has already shaped
the presentation, then applies the rules you saved:

| Rule | Effect on the section |
| --- | --- |
| `enabled: false` | The section is dropped from the assembly |
| `text: "…"` | The section text is replaced; `interpolate` is forced to `false` |
| `order: n` | The section is re-sorted under the new order |

Rewritten text never interpolates prompt variables. User input carrying a stray
`{{name}}` would otherwise raise `unknown prompt variable` and fail the whole
request.

Rules are stored per scope in `$DSH_HOME/prompt-inject-editor/state.json`:
`global` covers every assembly, and a child-agent scope key overrides the same
section for that scope alone.

## Known limits

- A `complete: true` section (a complete persona) wins over every rewrite:
  `assemble()` restores that single section as the whole prompt after the
  waterfall. The panel marks that section and shows a warning.
- Disabling a section does not unregister it. The tool schema still reaches the
  model; only its prompt text is gone.

## Panel

Sidebar icon → *Prompt inject*. Each row shows the section name, its length, and
badges for `disabled` / `rewritten`. *Rewrite text* seeds the editor with the
current text; emptying it restores the original. *Save and apply* writes the rule
file and takes effect on the next assembly — no restart.

## Routes

| Route | Contract |
| --- | --- |
| `GET /api/prompt-inject/state` | Returns `{ rules, path }` |
| `POST /api/prompt-inject/state` | Accepts `{ rules }`, normalizes, persists, returns `{ rules }`; rejects cross-site posts |
| `GET /api/prompt-inject/inventory` | Assembles once and returns every live section, context, and variable name |

## Install

Requires DSH and Node `>=22`. Install straight from git — no registry publish.

```sh
cd ~/.dsh/profiles/desktop
pnpm add github:outmanamme/dsh-prompt-inject-editor --save-exact
```

That writes the dependency and pins a commit. Then list the package name in the
same manifest's `dsh.profile.bundles`:

```json
{
  "dsh": {
    "profile": {
      "bundles": ["dsh-prompt-inject-editor"]
    }
  }
}
```

Restart DSH. The package carries its own `cordis.patch.yml` (an `insert`
layer), so the bundle entry registers the loader row with default config.

Do not hand-write a loader row into the profile's own `cordis.patch.yml`, and do
not copy the directory into `profile/node_modules` by hand — `profileDependencyNames()`
would not list it, so the row would die at load.

`lib/index.js` and `client.js` are committed on purpose: the package has no build
step, so a git install must find the runnable bundles in the tree.
