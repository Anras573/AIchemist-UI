import { execFile } from "child_process";
import { existsSync } from "fs";
import * as os from "os";
import * as path from "path";
import { resolveClaudePath } from "./config";

/**
 * Detects an existing Claude Code CLI login (`claude auth login`).
 *
 * The app never signs the user in, nor reads or stores their tokens: sign-in
 * happens in the CLI, and the Agent SDK's `claude` process uses its own login.
 * We only ask whether one exists.
 */

const AUTH_STATUS_TIMEOUT_MS = 5_000;

/** Runs `claude auth status` and resolves with its stdout, whatever the exit code. */
type AuthStatusRunner = (claudePath: string) => Promise<string>;

const defaultRunner: AuthStatusRunner = (claudePath) =>
  new Promise((resolve) => {
    execFile(
      claudePath,
      ["auth", "status", "--json"],
      { cwd: os.homedir(), timeout: AUTH_STATUS_TIMEOUT_MS, windowsHide: true },
      (_err, stdout) => resolve(stdout),
    );
  });

let runAuthStatus: AuthStatusRunner = defaultRunner;
export function _setAuthStatusRunnerForTests(fn: AuthStatusRunner | null): void {
  runAuthStatus = fn ?? defaultRunner;
}

/** Returns the reported login state, or null when the output isn't usable. */
function parseLoggedIn(stdout: string): boolean | null {
  try {
    const status = JSON.parse(stdout) as { loggedIn?: unknown } | null;
    return typeof status?.loggedIn === "boolean" ? status.loggedIn : null;
  } catch {
    return null;
  }
}

function credentialsFileExists(): boolean {
  const home = process.env.HOME || process.env.USERPROFILE || os.homedir();
  const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
  return existsSync(path.join(configDir, ".credentials.json"));
}

/**
 * True when Claude can run without an API key. Asks the CLI first, because on
 * macOS the login lives in the Keychain rather than in a file. Falls back to
 * looking for a token variable or credentials file when the CLI is missing,
 * too old, or can't be spawned directly (Windows `.cmd` shims). Never throws.
 */
export async function hasClaudeLogin(): Promise<boolean> {
  const claudePath = resolveClaudePath();
  if (claudePath) {
    try {
      const loggedIn = parseLoggedIn(await runAuthStatus(claudePath));
      if (loggedIn !== null) return loggedIn;
    } catch { /* couldn't spawn — use the fallback */ }
  }
  return Boolean(process.env.CLAUDE_CODE_OAUTH_TOKEN?.trim()) || credentialsFileExists();
}
