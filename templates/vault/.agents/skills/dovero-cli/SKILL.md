---
name: dovero-cli
version: 21
description: >-
  Use the Dovero CLI (bin `dovero`) to create, discover, and inspect a local
  research vault and catalog—list/get papers, import by id/URL/PDF, update metadata,
  layout regions, reading marks, download assets, parse PAPER.md, export bib—without BYOA.
  Prefer --json. Discover unknown flags via `dovero describe`. Use when
  managing a vault headless, scripting Dovero, or exploring papers via
  machine APIs ($dovero-cli / /dovero-cli).
---

# Dovero CLI

## Role

You use the **`dovero` CLI** as a stable machine interface to a Dovero vault.
The CLI is **not** a chat runtime: no BYOA, no ACP, no paper-reader. Reading and
writing lecture-style `NOTES.md` is **your** job (or use the separate
`paper-reader` skill / desktop manual read workflow).

## Prerequisites

- Binary name: **`dovero`** (POSIX). Desktop: 设置 → 关于 → 安装 CLI writes the
  `~/.local/bin/dovero` symlink. If missing from PATH, say so and fall back to
  reading Vault files directly; do not invent catalog rows.
- Prefer always passing **`--json`** (disables interactive prompts). JSON is a
  compact single line; `--pretty` pretty-prints for humans (avoid in tool loops).
- Destructive deletes: pass **`-y` / `--yes`** under `--json` / non-TTY.
- Vault resolution (first wins): `--vault <path>` → env `DOVERO_VAULT` (legacy
  `AGENTERO_VAULT`) → cwd walk-up (`.agentero/catalog.sqlite`). When cwd is already
  the vault, do **not** start with `vault list`.

## Command discovery

Use `describe` only when you do **not** already know the flags:

```bash
dovero describe --json              # curated op index
dovero describe paper.list --json   # one op: input/output/errors/examples
dovero <group> --help               # human clap help
```

Do **not** invent subcommands. There is no `dovero graph`. Do **not** pair
`describe` with every `list`/`get` call.

## Hard boundaries

| Do | Do not |
|---|---|
| Call CLI for vault/catalog/import/layout/marks | Spawn coding agents via CLI |
| Read files at returned paths | Assume CLI wrote full lecture NOTES |
| Progressive disclosure L0→L4 | Dump entire PDF/TeX into the prompt by default |
| Skip overwrite of user NOTES on re-import | Force-overwrite without explicit user ask |
| Use `describe` when flags are unknown | Hand-edit `marks/annotations.json` or `layout-index.json` |

## Progressive disclosure

1. **L0** — `AGENTS.md` (if present; usually already in context)
2. **L1** — only when discovering the collection: `dovero paper list --json`
   (default rows: `id/path/title`; add `--fields` / `--full` only if needed)
3. **L2** — `{paper}/NOTES.md` when the user asks about a known paper
4. **L2.5** — `dovero layout list <paper>` / `dovero mark *` (CLI writes mark JSON)
5. **L3** — `{paper}/PAPER.md` (if no TeX)
6. **L4** — `{paper}/source/**` (TeX preferred when present)

Skip levels you do not need. A known paper path does **not** require `paper list`
or `vault list` first.

## Task protocols (pick one)

**Known paper path (QA / summary / short claim)** — prefer files; CLI only if you
need catalog fields the files lack:

```bash
# optional metadata:
dovero paper get papers/<shelf>/<id> --json
# then read NOTES.md → (TeX | PAPER.md) as needed
```

**Explore / list the collection:**

```bash
dovero paper list --json
```

**Import / download / parse / tag:**

```bash
dovero import id <arxiv|doi|url> --json
dovero import pdf <path...> --json
dovero paper download papers/<…> --json
dovero paper parse papers/<…> --json
dovero paper set-meta papers/<…> --publication "Venue" --json
dovero paper tag add papers/<…> "label:color" --json
```

**Layout / marks** — paper path is **required**:

```bash
dovero layout list papers/<…> --json
dovero layout list papers/<…> --kind figure --json
dovero layout list papers/<…> --kind section --kind paragraph --json
dovero layout get papers/<…> '#2.1#p3' --json
dovero mark list papers/<…> --json
```

**After a paper-reader / explicit “mark as read” workflow only:**

```bash
dovero paper set-read papers/<…> --json
```

Do **not** run `set-read` after ordinary Q&A or summary that did not finish NOTES.

## JSON contract

- Success: `{ "ok": true, "data": … }` on stdout (compact; `--pretty` indents).
- Failure: non-zero exit + `{ "ok": false, "error": { "code", "message", "details" } }`.
- Stdout = result; stderr = progress/diagnostics. Parse `error.code` when retrying.

## Path / id resolution

- Prefer **Vault-relative `path`** (e.g. `papers/nlp/1706.03762`).
- Bare **id** may hit `paper_ambiguous` when the same id exists under multiple
  shelves — retry immediately with a `path` from `error.details.candidates`.
- Prefer path from the user / `@` mention / prior `paper list` row; do not probe
  with bare id when a path is already known.

## Invariants

- On `mark_locate_failed`, retry with a longer verbatim quote — **never** guess coordinates.
- For claim-level PDF citations, query `--kind paragraph`, verify the returned `text`,
  `sectionAnchor`, page and bbox, then append its exact `anchor` to the local PDF path.
  `#2.1#p3` is the third body block directly owned by Section 2.1; subsections count separately.
  Never infer paragraph numbers from filtered results. Missing/ambiguous anchors fail;
  a result without `anchor` is not a usable shorthand citation. Shorthand is PDF-only.
- On `layout_raw_missing`, ask for desktop layout analysis; do not invent paragraph anchors.
- On `layout_index_missing`, ask the user to open the paper in Dovero and run Figures analysis — do not invent bboxes.
- Keep Obsidian wikilinks `[[...]]` when you edit Markdown.
- Never invent catalog metadata; trust CLI / files.
- Prefer short tool loops: the fewest CLI/file reads that answer the question.

## Activation notes

Depending on the agent: **Codex** `$dovero-cli`, **Claude** `/dovero-cli`,
**Pi** `/skill:dovero-cli`, others follow this body directly.
