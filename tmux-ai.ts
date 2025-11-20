#!/usr/bin/env bun
// Or: #!/usr/bin/env node

import { spawnSync } from "node:child_process";

interface Options {
  session: string;
  window: string;
  layout: string;
  attach: boolean;
  debug: boolean;
  globalPrompt?: string;
  rawTools: string[];
}

interface ToolSpec {
  command: string;
  prompt?: string;
  title: string;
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
          claude, gemini, ca, copilot, codex, droid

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
  };

  const args = argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    const next = () => {
      i++;
      if (i >= args.length) {
        console.error(`Missing value for ${arg}`);
        process.exit(1);
      }
      return args[i];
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
        case "--session":
          opts.session = value ?? next();
          break;
        case "--window":
          opts.window = value ?? next();
          break;
        case "--tool":
          opts.rawTools.push(value ?? next());
          break;
        case "--prompt":
          opts.globalPrompt = value ?? next();
          break;
        case "--layout":
          opts.layout = value ?? next();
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
        case "-s":
          opts.session = next();
          break;
        case "-w":
          opts.window = next();
          break;
        case "-t":
          opts.rawTools.push(next());
          break;
        case "-p":
          opts.globalPrompt = next();
          break;
        case "-l":
          opts.layout = next();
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
  const DEFAULT_TOOLS = ["claude", "gemini", "ca", "copilot", "codex", "droid"];

  const raw = opts.rawTools.length > 0 ? opts.rawTools : DEFAULT_TOOLS;

  const tools: ToolSpec[] = raw
    .map((spec) => {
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
        return undefined;
      }

      const title = command.split(/\s+/)[0];

      return { command, prompt, title };
    })
    .filter((t): t is ToolSpec => !!t);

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
    winId = parts[0].trim();
    firstPaneId = parts[1].trim();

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
      winId = parts[0].trim();
      firstPaneId = parts[1].trim();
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
      firstPaneId = paneLines[0];
    }
  }

  return { winId, firstPaneId, sessionUsed };
}

function startToolInPane(paneId: string, tool: ToolSpec, debug: boolean) {
  const cmdWithPrompt = buildCommandWithPrompt(tool);

  // Send the command
  runTmux(["send-keys", "-t", paneId, cmdWithPrompt, "C-m"], {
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
  startToolInPane(currentPane, tools[0], opts.debug);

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

    startToolInPane(newPane, tools[j], opts.debug);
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

  const tools = buildToolSpecs(opts);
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
