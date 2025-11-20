# tmux-ai

A Bun/TypeScript CLI that launches multiple AI CLIs in a tmux window with per-pane or global prompts. Works both inside and outside tmux and keeps panes open on exit.

## Prerequisites

- tmux 3.x+
- Bun 1.3+ (or Node if you swap the shebang)

## Setup

```bash
bun install          # for type hints only
chmod +x tmux-ai.ts  # make the script directly runnable
```

## Run it

```bash
./tmux-ai.ts [options]                 # run directly with Bun shebang
bun run tmux-ai.ts -- [options]        # or via Bun
bun run tmux-ai -- [options]           # package script helper
```

Key flags:

- `-t, --tool <spec>` repeatable tool command (`cmd` or `cmd=prompt`)
- `-p, --prompt <text>` global prompt applied to panes without their own
- `-s, --session <name>` tmux session (default `ai`)
- `-w, --window <name>` tmux window (default `bots`)
- `-l, --layout <layout>` tmux layout (default `tiled`)
- `--no-attach` or `--attach` control attaching when outside tmux
- `--debug` echo tmux commands

Initial prompts are passed in the tool invocations (not after launch): ca/claude/codex/droid use a positional prompt, copilot uses `-p <prompt>`, and gemini uses `--prompt-interactive <prompt>` so it continues interactively after the first turn.

Behavior:

- Inside tmux: creates a new window in the current session and never attaches.
- Outside tmux: reuses/creates the session, makes the window, and attaches unless `--no-attach`.
- Default tools if none are provided: `claude`, `gemini`, `ca`, `copilot`, `codex`, `droid`.

## Examples

Default toolset in session `ai`, window `bots`:

```bash
./tmux-ai.ts
```

Custom tools plus a global prompt:

```bash
./tmux-ai.ts -t claude -t "copilot --model gpt-5" -p "You are my coding assistant."
```

Per-pane prompts:

```bash
./tmux-ai.ts \
  -t "claude=You are a strict code reviewer." \
  -t "gemini=Research assistant; prioritize citations." \
  -t "copilot --model gpt-5=Help me write and refactor code."
```

Different layout:

```bash
./tmux-ai.ts -l main-vertical -t claude -t gemini -t copilot
```

Suggested alias to mirror your original `muxai` function:

```bash
alias muxai="$HOME/bin/tmux-ai.ts"   # adjust path as needed
```
