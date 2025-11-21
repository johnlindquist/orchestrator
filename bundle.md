This file is a merged representation of the filtered codebase, combined into a single document by packx.

<file_summary>
This section contains a summary of this file.

<purpose>
This file contains a packed representation of filtered repository contents.
It is designed to be easily consumable by AI systems for analysis, code review,
or other automated processes.
</purpose>

<usage_guidelines>
- Treat this file as a snapshot of the repository's state
- Be aware that this file may contain sensitive information
</usage_guidelines>

<notes>
- Files were filtered by packx based on content and extension matching
- Total files included: 6
</notes>
</file_summary>

<directory_structure>
tmux-ai.ts
tsconfig.json
package.json
cli-help-docs.md
README.md
CLAUDE.md
</directory_structure>

<files>
This section contains the contents of the repository's files.

<file path="tmux-ai.ts">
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
  const firstTool = tools[0];
  if (!firstTool) return;
  startToolInPane(currentPane, firstTool, opts.debug);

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
    startToolInPane(newPane, tool, opts.debug);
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

</file>

<file path="tsconfig.json">
{
  "compilerOptions": {
    // Environment setup & latest features
    "lib": ["ESNext"],
    "target": "ESNext",
    "module": "Preserve",
    "moduleDetection": "force",
    "jsx": "react-jsx",
    "allowJs": true,

    // Bundler mode
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "noEmit": true,

    // Best practices
    "strict": true,
    "skipLibCheck": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,

    // Some stricter flags (disabled by default)
    "noUnusedLocals": false,
    "noUnusedParameters": false,
    "noPropertyAccessFromIndexSignature": false
  }
}

</file>

<file path="package.json">
{
  "name": "orchestrator",
  "module": "tmux-ai.ts",
  "type": "module",
  "private": true,
  "scripts": {
    "tmux-ai": "bun run tmux-ai.ts --"
  },
  "devDependencies": {
    "@types/bun": "latest"
  },
  "peerDependencies": {
    "typescript": "^5"
  }
}

</file>

<file path="cli-help-docs.md">
# CLI Help Documentation

## Claude

Usage: claude [options] [command] [prompt]

Claude Code - starts an interactive session by default, use -p/--print for
non-interactive output

Arguments:
  prompt                                            Your prompt

Options:
  -d, --debug [filter]                              Enable debug mode with optional category filtering (e.g., "api,hooks" or "!statsig,!file")
  --verbose                                         Override verbose mode setting from config
  -p, --print                                       Print response and exit (useful for pipes). Note: The workspace trust dialog is skipped when Claude is run with the -p mode. Only use this flag in directories you trust.
  --output-format <format>                          Output format (only works with --print): "text" (default), "json" (single result), or "stream-json" (realtime streaming) (choices: "text", "json", "stream-json")
  --json-schema <schema>                            JSON Schema for structured output validation. Example: {"type":"object","properties":{"name":{"type":"string"}},"required":["name"]}
  --include-partial-messages                        Include partial message chunks as they arrive (only works with --print and --output-format=stream-json)
  --input-format <format>                           Input format (only works with --print): "text" (default), or "stream-json" (realtime streaming input) (choices: "text", "stream-json")
  --mcp-debug                                       [DEPRECATED. Use --debug instead] Enable MCP debug mode (shows MCP server errors)
  --dangerously-skip-permissions                    Bypass all permission checks. Recommended only for sandboxes with no internet access.
  --allow-dangerously-skip-permissions              Enable bypassing all permission checks as an option, without it being enabled by default. Recommended only for sandboxes with no internet access.
  --replay-user-messages                            Re-emit user messages from stdin back on stdout for acknowledgment (only works with --input-format=stream-json and --output-format=stream-json)
  --allowedTools, --allowed-tools <tools...>        Comma or space-separated list of tool names to allow (e.g. "Bash(git:*) Edit")
  --tools <tools...>                                Specify the list of available tools from the built-in set. Use "" to disable all tools, "default" to use all tools, or specify tool names (e.g. "Bash,Edit,Read"). Only works with --print mode.
  --disallowedTools, --disallowed-tools <tools...>  Comma or space-separated list of tool names to deny (e.g. "Bash(git:*) Edit")
  --mcp-config <configs...>                         Load MCP servers from JSON files or strings (space-separated)
  --system-prompt <prompt>                          System prompt to use for the session
  --append-system-prompt <prompt>                   Append a system prompt to the default system prompt
  --permission-mode <mode>                          Permission mode to use for the session (choices: "acceptEdits", "bypassPermissions", "default", "dontAsk", "plan")
  -c, --continue                                    Continue the most recent conversation
  -r, --resume [sessionId]                          Resume a conversation - provide a session ID or interactively select a conversation to resume
  --fork-session                                    When resuming, create a new session ID instead of reusing the original (use with --resume or --continue)
  --model <model>                                   Model for the current session. Provide an alias for the latest model (e.g. 'sonnet' or 'opus') or a model's full name (e.g. 'claude-sonnet-4-5-20250929').
  --fallback-model <model>                          Enable automatic fallback to specified model when default model is overloaded (only works with --print)
  --settings <file-or-json>                         Path to a settings JSON file or a JSON string to load additional settings from
  --add-dir <directories...>                        Additional directories to allow tool access to
  --ide                                             Automatically connect to IDE on startup if exactly one valid IDE is available
  --strict-mcp-config                               Only use MCP servers from --mcp-config, ignoring all other MCP configurations
  --session-id <uuid>                               Use a specific session ID for the conversation (must be a valid UUID)
  --agents <json>                                   JSON object defining custom agents (e.g. '{"reviewer": {"description": "Reviews code", "prompt": "You are a code reviewer"}}')
  --setting-sources <sources>                       Comma-separated list of setting sources to load (user, project, local).
  --plugin-dir <paths...>                           Load plugins from directories for this session only (repeatable)
  -v, --version                                     Output the version number
  -h, --help                                        Display help for command

Commands:
  mcp                                               Configure and manage MCP servers
  plugin                                            Manage Claude Code plugins
  migrate-installer                                 Migrate from global npm installation to local installation
  setup-token                                       Set up a long-lived authentication token (requires Claude subscription)
  doctor                                            Check the health of your Claude Code auto-updater
  update                                            Check for updates and install if available
  install [options] [target]                        Install Claude Code native build. Use [target] to specify version (stable, latest, or specific version)

## CA (Cursor Agent)

Usage: cursor-agent [options] [command] [prompt...]

Start the Cursor Agent

Arguments:
  prompt                       Initial prompt for the agent

Options:
  -v, --version                Output the version number
  --api-key <key>              API key for authentication (can also use
                               CURSOR_API_KEY env var)
  -p, --print                  Print responses to console (for scripts or
                               non-interactive use). Has access to all tools,
                               including write and bash. (default: false)
  --output-format <format>     Output format (only works with --print): text |
                               json | stream-json (default: "text")
  --stream-partial-output      Stream partial output as individual text deltas
                               (only works with --print and stream-json format)
                               (default: false)
  -b, --background             Start in background mode (open composer picker on
                               launch) (default: false)
  --resume [chatId]            Resume a chat session. (default: false)
  --model <model>              Model to use (e.g., gpt-5, sonnet-4,
                               sonnet-4-thinking)
  -f, --force                  Force allow commands unless explicitly denied
                               (default: false)
  --approve-mcps               Automatically approve all MCP servers (only works
                               with --print/headless mode) (default: false)
  --browser                    Enable browser automation support (default:
                               false)
  -h, --help                   Display help for command

Commands:
  install-shell-integration    Install shell integration to ~/.zshrc
  uninstall-shell-integration  Remove shell integration from ~/.zshrc
  login                        Authenticate with Cursor. Set NO_OPEN_BROWSER to
                               disable browser opening.
  logout                       Sign out and clear stored authentication
  mcp                          Manage MCP servers
  status|whoami                View authentication status
  update|upgrade               Update Cursor Agent to the latest version
  create-chat                  Create a new empty chat and return its ID
  agent [prompt...]            Start the Cursor Agent
  ls                           Resume a chat session
  resume                       Resume the latest chat session
  help [command]               Display help for command

## Gemini

Usage: gemini [options] [command]

Gemini CLI - Launch an interactive CLI, use -p/--prompt for non-interactive mode

Commands:
  gemini [query..]             Launch Gemini CLI  [default]
  gemini mcp                   Manage MCP servers
  gemini extensions <command>  Manage Gemini CLI extensions.  [aliases: extension]

Positionals:
  query  Positional prompt. Defaults to one-shot; use -i/--prompt-interactive for interactive.

Options:
  -d, --debug                     Run in debug mode?  [boolean] [default: false]
  -m, --model                     Model  [string]
  -p, --prompt                    Prompt. Appended to input on stdin (if any).  [deprecated: Use the positional prompt instead. This flag will be removed in a future version.] [string]
  -i, --prompt-interactive        Execute the provided prompt and continue in interactive mode  [string]
  -s, --sandbox                   Run in sandbox?  [boolean]
  -y, --yolo                      Automatically accept all actions (aka YOLO mode, see https://www.youtube.com/watch?v=xvFZjo5PgG0 for more details)?  [boolean] [default: false]
      --approval-mode             Set the approval mode: default (prompt for approval), auto_edit (auto-approve edit tools), yolo (auto-approve all tools)  [string] [choices: "default", "auto_edit", "yolo"]
      --experimental-acp          Starts the agent in ACP mode  [boolean]
      --allowed-mcp-server-names  Allowed MCP server names  [array]
      --allowed-tools             Tools that are allowed to run without confirmation  [array]
  -e, --extensions                A list of extensions to use. If not provided, all extensions are used.  [array]
  -l, --list-extensions           List all available extensions and exit.  [boolean]
  -r, --resume                    Resume a previous session. Use "latest" for most recent or index number (e.g. --resume 5)  [string]
      --list-sessions             List available sessions for the current project and exit.  [boolean]
      --delete-session            Delete a session by index number (use --list-sessions to see available sessions).  [string]
      --include-directories       Additional directories to include in the workspace (comma-separated or multiple --include-directories)  [array]
      --screen-reader             Enable screen reader mode for accessibility.  [boolean]
  -o, --output-format             The format of the CLI output.  [string] [choices: "text", "json", "stream-json"]
  -v, --version                   Show version number  [boolean]
  -h, --help                      Show help  [boolean]

## Codex

Codex CLI

If no subcommand is specified, options will be forwarded to the interactive CLI.

Usage: codex [OPTIONS] [PROMPT]
       codex [OPTIONS] <COMMAND> [ARGS]

Commands:
  exec        Run Codex non-interactively [aliases: e]
  login       Manage login
  logout      Remove stored authentication credentials
  mcp         [experimental] Run Codex as an MCP server and manage MCP servers
  mcp-server  [experimental] Run the Codex MCP server (stdio transport)
  app-server  [experimental] Run the app server or related tooling
  completion  Generate shell completion scripts
  sandbox     Run commands within a Codex-provided sandbox [aliases: debug]
  apply       Apply the latest diff produced by Codex agent as a `git apply` to your local working
              tree [aliases: a]
  resume      Resume a previous interactive session (picker by default; use --last to continue the
              most recent)
  cloud       [EXPERIMENTAL] Browse tasks from Codex Cloud and apply changes locally
  features    Inspect feature flags
  help        Print this message or the help of the given subcommand(s)

Arguments:
  [PROMPT]
          Optional user prompt to start the session

Options:
  -c, --config <key=value>
          Override a configuration value that would otherwise be loaded from `~/.codex/config.toml`.
          Use a dotted path (`foo.bar.baz`) to override nested values. The `value` portion is parsed
          as TOML. If it fails to parse as TOML, the raw string is used as a literal.
          
          Examples: - `-c model="o3"` - `-c 'sandbox_permissions=["disk-full-read-access"]'` - `-c
          shell_environment_policy.inherit=all`

      --enable <FEATURE>
          Enable a feature (repeatable). Equivalent to `-c features.<name>=true`

      --disable <FEATURE>
          Disable a feature (repeatable). Equivalent to `-c features.<name>=false`

  -i, --image <FILE>...
          Optional image(s) to attach to the initial prompt

  -m, --model <MODEL>
          Model the agent should use

      --oss
          Convenience flag to select the local open source model provider. Equivalent to -c
          model_provider=oss; verifies a local LM Studio or Ollama server is running

      --local-provider <OSS_PROVIDER>
          Specify which local provider to use (lmstudio or ollama). If not specified with --oss,
          will use config default or show selection

  -p, --profile <CONFIG_PROFILE>
          Configuration profile from config.toml to specify default options

  -s, --sandbox <SANDBOX_MODE>
          Select the sandbox policy to use when executing model-generated shell commands
          
          [possible values: read-only, workspace-write, danger-full-access]

  -a, --ask-for-approval <APPROVAL_POLICY>
          Configure when the model requires human approval before executing a command

          Possible values:
          - untrusted:  Only run "trusted" commands (e.g. ls, cat, sed) without asking for user
            approval. Will escalate to the user if the model proposes a command that is not in the
            "trusted" set
          - on-failure: Run all commands without asking for user approval. Only asks for approval if
            a command fails to execute, in which case it will escalate to the user to ask for
            un-sandboxed execution
          - on-request: The model decides when to ask the user for approval
          - never:      Never ask for user approval Execution failures are immediately returned to
            the model

      --full-auto
          Convenience alias for low-friction sandboxed automatic execution (-a on-request, --sandbox
          workspace-write)

      --dangerously-bypass-approvals-and-sandbox
          Skip all confirmation prompts and execute commands without sandboxing. EXTREMELY
          DANGEROUS. Intended solely for running in environments that are externally sandboxed

  -C, --cd <DIR>
          Tell the agent to use the specified directory as its working root

      --search
          Enable web search (off by default). When enabled, the native Responses `web_search` tool
          is available to the model (no per‑call approval)

      --add-dir <DIR>
          Additional directories that should be writable alongside the primary workspace

  -h, --help
          Print help (see a summary with '-h')

  -V, --version
          Print version

## Droid

[?25l[2K[1G[32m⠋ Checking for updates...[0m[2K[1G[32m⠙ Checking for updates...[0m[2K[1G[?25h[32m✓ Already up to date[0m
Usage: droid [options] [command] [prompt...]

Droid - Factory's AI coding agent in your terminal

Options:
  -v, --version             output the version number
  -r, --resume [sessionId]  Resume a session (defaults to last modified)
  -h, --help                display help for command

Commands:
  exec [options] [prompt]   Execute a single command (non-interactive mode)
  mcp                       Manage MCP servers

Running 'droid' without any options starts interactive mode.
Provide an inline prompt to start the session with initial context.

Examples:
  droid "review app.tsx"              Start interactive mode with an initial prompt
  droid                               Start interactive mode (default)
  droid exec "analyze this file"      Run non-interactively (for scripts/automation)
  droid exec - < prompt.txt           Execute from stdin (non-interactive)
  droid exec --help                   Show exec command options

For more details, see: https://docs.factory.ai/factory-cli/getting-started/overview

## Copilot

Usage: copilot [options] [command]

GitHub Copilot CLI - An AI-powered coding assistant

Options:
  --add-dir <directory>               Add a directory to the allowed list for
                                      file access (can be used multiple times)
  --additional-mcp-config <json>      Additional MCP servers configuration as
                                      JSON string or file path (prefix with @)
                                      (can be used multiple times; augments
                                      config from ~/.copilot/mcp-config.json for
                                      this session)
  --agent <agent>                     Specify a custom agent to use, only in
                                      prompt mode
  --allow-all-paths                   Disable file path verification and allow
                                      access to any path
  --allow-all-tools                   Allow all tools to run automatically
                                      without confirmation; required for
                                      non-interactive mode (env:
                                      COPILOT_ALLOW_ALL)
  --allow-tool [tools...]             Allow specific tools
  --banner                            Show the startup banner
  --continue                          Resume the most recent session
  --deny-tool [tools...]              Deny specific tools, takes precedence over
                                      --allow-tool or --allow-all-tools
  --disable-builtin-mcps              Disable all built-in MCP servers
                                      (currently: github-mcp-server)
  --disable-mcp-server <server-name>  Disable a specific MCP server (can be used
                                      multiple times)
  --disable-parallel-tools-execution  Disable parallel execution of tools (LLM
                                      can still make parallel tool calls, but
                                      they will be executed sequentially)
  --disallow-temp-dir                 Prevent automatic access to the system
                                      temporary directory
  --enable-all-github-mcp-tools       Enable all GitHub MCP server tools instead
                                      of the default CLI subset
  -h, --help                          display help for command
  --log-dir <directory>               Set log file directory (default:
                                      ~/.copilot/logs/)
  --log-level <level>                 Set the log level (choices: "none",
                                      "error", "warning", "info", "debug",
                                      "all", "default")
  --model <model>                     Set the AI model to use (choices:
                                      "claude-sonnet-4.5", "claude-sonnet-4",
                                      "claude-haiku-4.5", "gpt-5", "gpt-5.1",
                                      "gpt-5.1-codex-mini", "gpt-5.1-codex",
                                      "gemini-3-pro-preview")
  --no-color                          Disable all color output
  --no-custom-instructions            Disable loading of custom instructions
                                      from AGENTS.md and related files
  -p, --prompt <text>                 Execute a prompt directly without
                                      interactive mode
  --resume [sessionId]                Resume from a previous session (optionally
                                      specify session ID)
  --screen-reader                     Enable screen reader optimizations
  --stream <mode>                     Enable or disable streaming mode (choices:
                                      "on", "off")
  -v, --version                       show version information

Commands:
  help [topic]                        Display help information

Help Topics:
  config       Configuration Settings
  commands     Interactive Mode Commands
  environment  Environment Variables
  logging      Logging
  permissions  Tool Permissions

Examples:
  # Start interactive mode
  $ copilot

  # Execute a prompt in non-interactive mode
  $ copilot -p "Fix the bug in main.js" --allow-all-tools

  # Start with a specific model
  $ copilot --model gpt-5

  # Resume the most recent session
  $ copilot --continue

  # Resume a previous session using session picker
  $ copilot --resume

  # Resume with auto-approval
  $ copilot --allow-all-tools --resume

  # Allow access to additional directory
  $ copilot --add-dir /home/user/projects

  # Allow multiple directories
  $ copilot --add-dir ~/workspace --add-dir /tmp

  # Disable path verification (allow access to any path)
  $ copilot --allow-all-paths

  # Allow all git commands except git push
  $ copilot --allow-tool 'shell(git:*)' --deny-tool 'shell(git push)'

  # Allow all file editing
  $ copilot --allow-tool 'write'

  # Allow all but one specific tool from MCP server with name "MyMCP"
  $ copilot --deny-tool 'MyMCP(denied_tool)' --allow-tool 'MyMCP'


</file>

<file path="README.md">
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

</file>

<file path="CLAUDE.md">
---
description: Use Bun instead of Node.js, npm, pnpm, or vite.
globs: "*.ts, *.tsx, *.html, *.css, *.js, *.jsx, package.json"
alwaysApply: false
---

Default to using Bun instead of Node.js.

- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun build <file.html|file.ts|file.css>` instead of `webpack` or `esbuild`
- Use `bun install` instead of `npm install` or `yarn install` or `pnpm install`
- Use `bun run <script>` instead of `npm run <script>` or `yarn run <script>` or `pnpm run <script>`
- Bun automatically loads .env, so don't use dotenv.

## APIs

- `Bun.serve()` supports WebSockets, HTTPS, and routes. Don't use `express`.
- `bun:sqlite` for SQLite. Don't use `better-sqlite3`.
- `Bun.redis` for Redis. Don't use `ioredis`.
- `Bun.sql` for Postgres. Don't use `pg` or `postgres.js`.
- `WebSocket` is built-in. Don't use `ws`.
- Prefer `Bun.file` over `node:fs`'s readFile/writeFile
- Bun.$`ls` instead of execa.

## Testing

Use `bun test` to run tests.

```ts#index.test.ts
import { test, expect } from "bun:test";

test("hello world", () => {
  expect(1).toBe(1);
});
```

## Frontend

Use HTML imports with `Bun.serve()`. Don't use `vite`. HTML imports fully support React, CSS, Tailwind.

Server:

```ts#index.ts
import index from "./index.html"

Bun.serve({
  routes: {
    "/": index,
    "/api/users/:id": {
      GET: (req) => {
        return new Response(JSON.stringify({ id: req.params.id }));
      },
    },
  },
  // optional websocket support
  websocket: {
    open: (ws) => {
      ws.send("Hello, world!");
    },
    message: (ws, message) => {
      ws.send(message);
    },
    close: (ws) => {
      // handle close
    }
  },
  development: {
    hmr: true,
    console: true,
  }
})
```

HTML files can import .tsx, .jsx or .js files directly and Bun's bundler will transpile & bundle automatically. `<link>` tags can point to stylesheets and Bun's CSS bundler will bundle.

```html#index.html
<html>
  <body>
    <h1>Hello, world!</h1>
    <script type="module" src="./frontend.tsx"></script>
  </body>
</html>
```

With the following `frontend.tsx`:

```tsx#frontend.tsx
import React from "react";

// import .css files directly and it works
import './index.css';

import { createRoot } from "react-dom/client";

const root = createRoot(document.body);

export default function Frontend() {
  return <h1>Hello, world!</h1>;
}

root.render(<Frontend />);
```

Then, run index.ts

```sh
bun --hot ./index.ts
```

For more information, read the Bun API docs in `node_modules/bun-types/docs/**.md`.

</file>

</files>