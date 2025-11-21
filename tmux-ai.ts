#!/usr/bin/env bun
// Or: #!/usr/bin/env node

import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

interface Options {
  session: string;
  window: string;
  layout: string;
  attach: boolean;
  debug: boolean;
  globalPrompt?: string;
  rawTools: string[];
  worktrees: boolean;
}

interface ToolSpec {
  command: string;
  prompt?: string;
  title: string;
  worktreePath?: string;
}

function shellQuote(str: string): string {
  return `'${str.replace(/'/g, `'\\''`)}'`;
}

function buildCommandWithPrompt(tool: ToolSpec): string {
  if (!tool.prompt) return tool.command;

  const quotedPrompt = shellQuote(tool.prompt);
  const base = tool.title;

  switch (base) {
    case "ca":
    case "cursor-agent":
      // cursor-agent [prompt...]
      return `${tool.command} ${quotedPrompt}`;
    case "claude":
      // claude [prompt]
      return `${tool.command} ${quotedPrompt}`;
    case "copilot":
      // copilot -p <prompt> to seed the run
      return `${tool.command} -p ${quotedPrompt}`;
    case "codex":
      // codex [prompt]
      return `${tool.command} ${quotedPrompt}`;
    case "gemini":
      // gemini --prompt-interactive <prompt> to execute then stay interactive
      return `${tool.command} --prompt-interactive ${quotedPrompt}`;
    case "droid":
      // droid [prompt...]
      return `${tool.command} ${quotedPrompt}`;
    case "cline":
      // cline [prompt]
      return `${tool.command} ${quotedPrompt}`;
    default:
      // Fallback: append prompt as last arg
      return `${tool.command} ${quotedPrompt}`;
  }
}

function printHelp() {
  const msg = `
tmux-ai: launch multiple AI CLIs in a tmux window

Usage:
  tmux-ai [options]

Options:
  -s, --session <name>         tmux session name to use/create (default: "ai")
  -w, --window <name>          tmux window name (default: "bots")
  -t, --tool <spec>            tool command to run; can be repeated.
                               Format: "<command>" or "<command>=<initial prompt>"
                               Examples:
                                 -t claude
                                 -t "copilot --model gpt-5"
                                 -t "gemini=You are my research assistant"
  -p, --prompt <text>          global initial prompt sent to every pane
                               (ignored for a tool if its own "=prompt" is set)
  -l, --layout <layout>        tmux layout (default: "tiled")
                               Common values: tiled, even-horizontal, even-vertical,
                               main-horizontal, main-vertical
  -T, --worktrees              create a git worktree per tool under .worktrees/
                               and run each tool from its own checkout
      --no-attach              do NOT attach to the session if started outside tmux
      --attach                 force attach when outside tmux (default behavior)
      --debug                  print tmux commands as they are executed
  -h, --help                   show this help and exit
      --version                print version and exit

Behavior:
  - If run *inside* tmux:
      • Creates a new window in the current session and never attaches.
  - If run *outside* tmux:
      • Uses/creates the given session, creates a window, and attaches by default.
  - If no --tool flags are given:
      • Uses this default set:
          claude, gemini, ca, copilot, codex, droid, cline
  - If --worktrees is set:
      • Requires running inside a git repository.
      • Creates .worktrees/ in the repo root (and ensures it is ignored in .gitignore).
      • Creates a detached git worktree per tool and runs each tool in its own checkout.

Examples:
  # Default tools in a new / existing session "ai", window "bots"
  tmux-ai

  # Only Claude and Copilot, with a global prompt
  tmux-ai -t claude -t "copilot --model gpt-5" -p "You are my coding assistant"

  # Different prompts for each tool
  tmux-ai \\
    -t "claude=You are a strict code reviewer" \\
    -t "gemini=You are a research assistant"

  # Use a different layout
  tmux-ai -l main-vertical -t claude -t gemini -t copilot
`;
  console.log(msg.trim() + "\n");
}

function parseArgs(argv: string[]): Options {
  const opts: Options = {
    session: "ai",
    window: "bots",
    layout: "tiled",
    attach: true,
    debug: false,
    globalPrompt: undefined,
    rawTools: [],
    worktrees: false,
  };

  const args = argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === undefined) continue;

    const next = (): string => {
      i++;
      const value = args[i];
      if (value === undefined) {
        console.error(`Missing value for ${arg}`);
        process.exit(1);
      }
      return value;
    };

    // Handle --flag=value form
    if (arg.startsWith("--")) {
      const eqIndex = arg.indexOf("=");
      let flag = arg;
      let value: string | undefined;
      if (eqIndex !== -1) {
        flag = arg.slice(0, eqIndex);
        value = arg.slice(eqIndex + 1);
      }

      switch (flag) {
        case "--session": {
          const sessionVal = value ?? next();
          opts.session = sessionVal;
          break;
        }
        case "--window": {
          const windowVal = value ?? next();
          opts.window = windowVal;
          break;
        }
        case "--tool": {
          const toolVal = value ?? next();
          opts.rawTools.push(toolVal);
          break;
        }
        case "--prompt": {
          const promptVal = value ?? next();
          opts.globalPrompt = promptVal;
          break;
        }
        case "--layout": {
          const layoutVal = value ?? next();
          opts.layout = layoutVal;
          break;
        }
        case "--worktrees":
          opts.worktrees = true;
          break;
        case "--no-attach":
          opts.attach = false;
          break;
        case "--attach":
          opts.attach = true;
          break;
        case "--debug":
          opts.debug = true;
          break;
        case "--help":
          printHelp();
          process.exit(0);
        case "--version":
          console.log("tmux-ai 0.1.0");
          process.exit(0);
        default:
          console.error(`Unknown option: ${flag}`);
          printHelp();
          process.exit(1);
      }
      continue;
    }

    // Short flags
    if (arg.startsWith("-") && arg.length > 1) {
      switch (arg) {
        case "-s": {
          const sessionVal = next();
          opts.session = sessionVal;
          break;
        }
        case "-w": {
          const windowVal = next();
          opts.window = windowVal;
          break;
        }
        case "-t": {
          const toolVal = next();
          opts.rawTools.push(toolVal);
          break;
        }
        case "-p": {
          const promptVal = next();
          opts.globalPrompt = promptVal;
          break;
        }
        case "-l": {
          const layoutVal = next();
          opts.layout = layoutVal;
          break;
        }
        case "-T":
          opts.worktrees = true;
          break;
        case "-h":
          printHelp();
          process.exit(0);
        default:
          console.error(`Unknown option: ${arg}`);
          printHelp();
          process.exit(1);
      }
      continue;
    }

    // Anything else: treat as a tool command for convenience
    opts.rawTools.push(arg);
  }

  return opts;
}

function runTmux(
  args: string[],
  opts?: { captureStdout?: boolean; ignoreError?: boolean; debug?: boolean }
): string {
  const { captureStdout = true, ignoreError = false, debug = false } = opts ?? {};
  const env = {
    TERM: process.env.TERM ?? "xterm-256color",
    ...process.env,
  };
  const stdio: ("inherit" | "pipe")[] = [
    "inherit",
    captureStdout ? "pipe" : "inherit",
    captureStdout ? "pipe" : "inherit",
  ];

  if (debug) {
    console.error("$ tmux " + args.join(" "));
  }

  const result = spawnSync("tmux", args, {
    encoding: "utf8",
    env,
    stdio,
  });

  if (result.error) {
    if ((result.error as any).code === "ENOENT") {
      console.error("tmux not found in PATH. Install tmux and try again.");
      process.exit(1);
    }
    if (!ignoreError) {
      console.error("Error running tmux:", result.error.message);
      process.exit(1);
    }
  }

  if (result.status !== 0 && !ignoreError) {
    const stderr = (result.stderr || "").toString().trim();
    const stdout = (result.stdout || "").toString().trim();
    const msg = stderr || stdout || `tmux exited with status ${result.status}`;
    console.error(msg);
    process.exit(result.status ?? 1);
  }

  if (!captureStdout) {
    return "";
  }
  return (result.stdout || "").toString().trim();
}

function runGit(
  args: string[],
  opts?: { captureStdout?: boolean; ignoreError?: boolean; debug?: boolean; cwd?: string }
): string {
  const { captureStdout = true, ignoreError = false, debug = false, cwd } = opts ?? {};
  const stdio: ("inherit" | "pipe")[] = [
    "inherit",
    captureStdout ? "pipe" : "inherit",
    captureStdout ? "pipe" : "inherit",
  ];

  if (debug) {
    console.error("$ git " + args.join(" "));
  }

  const result = spawnSync("git", args, {
    encoding: "utf8",
    env: process.env,
    cwd,
    stdio,
  });

  if (result.error) {
    if ((result.error as any).code === "ENOENT") {
      console.error("git not found in PATH. Install git and try again.");
      process.exit(1);
    }
    if (!ignoreError) {
      console.error("Error running git:", result.error.message);
      process.exit(1);
    }
  }

  if (result.status !== 0 && !ignoreError) {
    const stderr = (result.stderr || "").toString().trim();
    const stdout = (result.stdout || "").toString().trim();
    const msg = stderr || stdout || `git exited with status ${result.status}`;
    console.error(msg);
    process.exit(result.status ?? 1);
  }

  if (!captureStdout) {
    return "";
  }
  return (result.stdout || "").toString().trim();
}

function ensureTmuxAvailable(debug: boolean) {
  const res = spawnSync("tmux", ["-V"], {
    encoding: "utf8",
    env: { TERM: process.env.TERM ?? "xterm-256color", ...process.env },
    stdio: ["inherit", "pipe", "pipe"],
  });
  if (res.error) {
    if ((res.error as any).code === "ENOENT") {
      console.error("tmux not found in PATH. Install tmux and try again.");
    } else {
      console.error("Failed to run 'tmux -V':", res.error.message);
    }
    process.exit(1);
  }
  if (res.status !== 0) {
    if (debug) {
      console.error("'tmux -V' failed:", (res.stderr || "").toString());
    }
    console.error("tmux appears to be installed but 'tmux -V' failed.");
    process.exit(res.status ?? 1);
  }
}

function buildToolSpecs(opts: Options): ToolSpec[] {
  const DEFAULT_TOOLS = ["claude", "gemini", "ca", "copilot", "codex", "droid", "cline"];

  const raw = opts.rawTools.length > 0 ? opts.rawTools : DEFAULT_TOOLS;

  const tools: ToolSpec[] = [];

  for (const spec of raw) {
    const eqIndex = spec.indexOf("=");
    let command = spec;
    let prompt: string | undefined;

    if (eqIndex !== -1) {
      const left = spec.slice(0, eqIndex);
      const right = spec.slice(eqIndex + 1);
      command = left;
      if (right.trim().length > 0) {
        prompt = right;
      }
    }

    command = command.trim();
    if (!command) {
      continue;
    }

    const title = command
      .split(/\s+/)
      .map((part) => part.trim())
      .filter(Boolean)[0];

    if (!title) {
      continue;
    }

    tools.push({ command, prompt, title });
  }

  // Apply global prompt where tool-specific prompt is not set
  if (opts.globalPrompt) {
    for (const t of tools) {
      if (t.prompt === undefined) {
        t.prompt = opts.globalPrompt;
      }
    }
  }

  if (tools.length === 0) {
    console.error("No valid tools specified after parsing. Nothing to launch.");
    process.exit(1);
  }

  return tools;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "tool"
  );
}

function findAvailableWorktreePath(root: string, baseName: string): string {
  const safeBase = baseName || "worktree";
  let candidateName = safeBase;
  let candidatePath = join(root, candidateName);
  let counter = 1;

  while (existsSync(candidatePath)) {
    candidateName = `${safeBase}-${counter}`;
    candidatePath = join(root, candidateName);
    counter++;
  }

  return candidatePath;
}

function ensureWorktreesGitignore(repoRoot: string, debug: boolean): void {
  const gitignorePath = join(repoRoot, ".gitignore");
  const entryVariants = new Set([".worktrees", ".worktrees/", ".worktrees/*"]);

  try {
    if (!existsSync(gitignorePath)) {
      writeFileSync(gitignorePath, ".worktrees/\n", "utf8");
      if (debug) {
        console.error("[tmux-ai] Created .gitignore and added .worktrees/ entry");
      }
      return;
    }

    const contents = readFileSync(gitignorePath, "utf8");
    const hasEntry = contents
      .split(/\r?\n/)
      .map((line) => line.trim())
      .some((line) => entryVariants.has(line));

    if (!hasEntry) {
      const needsNewline = contents.length > 0 && !contents.endsWith("\n");
      const toAppend = `${needsNewline ? "\n" : ""}.worktrees/\n`;
      appendFileSync(gitignorePath, toAppend, "utf8");
      if (debug) {
        console.error("[tmux-ai] Added .worktrees/ to .gitignore");
      }
    }
  } catch (err) {
    console.error(
      "Failed to ensure .worktrees is listed in .gitignore:",
      err instanceof Error ? err.message : String(err)
    );
    process.exit(1);
  }
}

function getGitTopLevel(debug: boolean): string {
  const out = runGit(["rev-parse", "--show-toplevel"], {
    captureStdout: true,
    debug,
  });

  const trimmed = out.trim();
  if (!trimmed) {
    console.error(
      "Failed to determine git repository root. Are you running tmux-ai inside a git repository?"
    );
    process.exit(1);
  }

  return trimmed;
}

function setupWorktreesForTools(tools: ToolSpec[], opts: Options): void {
  if (tools.length === 0) return;

  const repoRoot = getGitTopLevel(opts.debug);
  const worktreesRoot = join(repoRoot, ".worktrees");

  try {
    mkdirSync(worktreesRoot, { recursive: true });
  } catch (err) {
    console.error(
      "Failed to create .worktrees directory:",
      err instanceof Error ? err.message : String(err)
    );
    process.exit(1);
  }

  ensureWorktreesGitignore(repoRoot, opts.debug);

  tools.forEach((tool, index) => {
    const baseName = `${slugify(tool.title)}-${index + 1}`;
    const worktreePath = findAvailableWorktreePath(worktreesRoot, baseName);

    // Detached HEAD at current commit - ideal for experiments/comparisons.
    runGit(["worktree", "add", "--detach", worktreePath], {
      captureStdout: true,
      debug: opts.debug,
      cwd: repoRoot,
    });

    tool.worktreePath = worktreePath;

    if (opts.debug) {
      console.error(`[tmux-ai] Created worktree for ${tool.title} at ${worktreePath}`);
    }
  });

  if (opts.debug) {
    console.error(`[tmux-ai] Worktrees root: ${worktreesRoot}`);
  }
}

function createWindowAndSession(
  opts: Options,
  inTmux: boolean
): { winId: string; firstPaneId: string; sessionUsed: string } {
  let winId: string;
  let firstPaneId: string;
  let sessionUsed = opts.session;

  if (inTmux) {
    // New window in the current session; ignore opts.session
    const out = runTmux(
      ["new-window", "-P", "-F", "#{window_id}|#{pane_id}", "-n", opts.window],
      { captureStdout: true, debug: opts.debug }
    );
    const parts = out.split("|");
    if (parts.length < 2) {
      console.error("Failed to parse tmux new-window output:", out);
      process.exit(1);
    }
    const [winIdRaw, paneIdRaw] = parts;
    if (!winIdRaw || !paneIdRaw) {
      console.error("Tmux did not return window/pane ids:", out);
      process.exit(1);
    }
    winId = winIdRaw.trim();
    firstPaneId = paneIdRaw.trim();

    // Determine actual session name (for completeness)
    const sess = runTmux(["display-message", "-p", "#S"], {
      captureStdout: true,
      debug: opts.debug,
    });
    sessionUsed = sess || opts.session;
  } else {
    // Not in tmux; use or create the requested session
    const hasSession = spawnSync("tmux", ["has-session", "-t", opts.session], {
      encoding: "utf8",
    });

    if (hasSession.status === 0) {
      // Session exists: create a new window in it
      const out = runTmux(
        [
          "new-window",
          "-t",
          opts.session,
          "-P",
          "-F",
          "#{window_id}|#{pane_id}",
          "-n",
          opts.window,
        ],
        { captureStdout: true, debug: opts.debug }
      );
      const parts = out.split("|");
      if (parts.length < 2) {
        console.error("Failed to parse tmux new-window output:", out);
        process.exit(1);
      }
      const [winIdRaw, paneIdRaw] = parts;
      if (!winIdRaw || !paneIdRaw) {
        console.error("Tmux did not return window/pane ids:", out);
        process.exit(1);
      }
      winId = winIdRaw.trim();
      firstPaneId = paneIdRaw.trim();
    } else {
      // No session: create a new detached session and grab its first pane
      runTmux(
        ["new-session", "-d", "-s", opts.session, "-n", opts.window],
        { captureStdout: false, debug: opts.debug }
      );
      winId = runTmux(
        ["display-message", "-p", "-t", `${opts.session}:${opts.window}`, "#{window_id}"],
        { captureStdout: true, debug: opts.debug }
      ).trim();

      const panesOutput = runTmux(
        ["list-panes", "-t", `${opts.session}:${opts.window}`, "-F", "#{pane_id}"],
        { captureStdout: true, debug: opts.debug }
      );
      const paneLines = panesOutput.split("\n").map((l) => l.trim()).filter(Boolean);
      if (paneLines.length === 0) {
        console.error("Failed to find initial pane in new tmux session/window.");
        process.exit(1);
      }
      const initialPane = paneLines[0];
      if (!initialPane) {
        console.error("Tmux reported an empty pane id for new session/window.");
        process.exit(1);
      }
      firstPaneId = initialPane;
    }
  }

  return { winId, firstPaneId, sessionUsed };
}

function startToolInPane(
  paneId: string,
  tool: ToolSpec,
  debug: boolean,
  cwd?: string
) {
  const cmdWithPrompt = buildCommandWithPrompt(tool);
  const fullCommand = cwd
    ? `cd ${shellQuote(cwd)} && ${cmdWithPrompt}`
    : cmdWithPrompt;

  // Send the command (optionally prefixed with cd)
  runTmux(["send-keys", "-t", paneId, fullCommand, "C-m"], {
    captureStdout: false,
    debug,
  });

  // Set pane title (best effort)
  if (tool.title) {
    runTmux(["select-pane", "-t", paneId, "-T", tool.title], {
      captureStdout: false,
      ignoreError: true,
      debug,
    });
  }
}

function setupPanes(
  winId: string,
  firstPaneId: string,
  tools: ToolSpec[],
  opts: Options
) {
  if (tools.length === 0) return;

  // Keep panes open if commands exit quickly
  runTmux(
    ["set-window-option", "-t", winId, "remain-on-exit", "on"],
    { captureStdout: false, debug: opts.debug }
  );

  let currentPane = firstPaneId;

  // First tool in existing pane
  const firstTool = tools[0];
  if (!firstTool) return;
  startToolInPane(currentPane, firstTool, opts.debug, firstTool.worktreePath);

  // Remaining tools in split panes
  for (let j = 1; j < tools.length; j++) {
    const i = j + 1; // for parity with original zsh (1-based)
    const splitFlag = i % 2 === 0 ? "-h" : "-v";

    const newPane = runTmux(
      ["split-window", splitFlag, "-P", "-F", "#{pane_id}", "-t", currentPane],
      { captureStdout: true, debug: opts.debug }
    ).trim();

    if (!newPane) {
      console.error("Failed to create a new tmux pane.");
      process.exit(1);
    }

    const tool = tools[j];
    if (!tool) {
      continue;
    }
    startToolInPane(newPane, tool, opts.debug, tool.worktreePath);
    currentPane = newPane;
  }

  // Apply chosen layout
  runTmux(
    ["select-layout", "-t", winId, opts.layout],
    { captureStdout: false, debug: opts.debug }
  );

  // Rename & select window (best effort rename)
  runTmux(
    ["rename-window", "-t", winId, opts.window],
    { captureStdout: false, ignoreError: true, debug: opts.debug }
  );
  runTmux(
    ["select-window", "-t", winId],
    { captureStdout: false, debug: opts.debug }
  );
}

function main() {
  const opts = parseArgs(process.argv);
  ensureTmuxAvailable(opts.debug);

  if (opts.worktrees && !opts.globalPrompt) {
    console.error(
      "[tmux-ai] Warning: --worktrees is enabled but no global prompt (-p/--prompt) was provided. Each tool will start without a shared initial task."
    );
  }

  const tools = buildToolSpecs(opts);
  if (opts.worktrees) {
    setupWorktreesForTools(tools, opts);
  }
  const inTmux = !!process.env.TMUX;

  const { winId, firstPaneId, sessionUsed } = createWindowAndSession(
    opts,
    inTmux
  );

  setupPanes(winId, firstPaneId, tools, opts);

  // Attach if started outside tmux and attach is enabled
  if (!inTmux && opts.attach) {
    runTmux(
      ["attach-session", "-t", sessionUsed],
      { captureStdout: false, debug: opts.debug }
    );
  }
}

main();
