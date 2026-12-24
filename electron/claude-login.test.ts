// @vitest-environment node
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _setAuthStatusRunnerForTests, hasClaudeLogin } from "./claude-login";

describe("hasClaudeLogin", () => {
  let configDir: string;

  beforeEach(() => {
    configDir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-login-"));
    vi.stubEnv("CLAUDE_CONFIG_DIR", configDir);
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "");
    vi.stubEnv("CLAUDE_CODE_PATH", "/fake/claude");
  });

  afterEach(() => {
    _setAuthStatusRunnerForTests(null);
    vi.unstubAllEnvs();
    fs.rmSync(configDir, { recursive: true, force: true });
  });

  const writeCredentials = () => fs.writeFileSync(path.join(configDir, ".credentials.json"), "{}");

  it("trusts the CLI when signed in without a credentials file (macOS Keychain)", async () => {
    const run = vi.fn(async () => '{"loggedIn": true}');
    _setAuthStatusRunnerForTests(run);
    expect(await hasClaudeLogin()).toBe(true);
    expect(run).toHaveBeenCalledWith("/fake/claude");
  });

  it("trusts the CLI when signed out, even if a stale credentials file exists", async () => {
    writeCredentials();
    _setAuthStatusRunnerForTests(async () => '{"loggedIn": false}');
    expect(await hasClaudeLogin()).toBe(false);
  });

  it.each(["", "error: unknown command 'auth'", "null", "{}"])(
    "falls back to the credentials file when the CLI prints %j",
    async (stdout) => {
      _setAuthStatusRunnerForTests(async () => stdout);
      expect(await hasClaudeLogin()).toBe(false);
      writeCredentials();
      expect(await hasClaudeLogin()).toBe(true);
    },
  );

  it("falls back to CLAUDE_CODE_OAUTH_TOKEN when the CLI can't be spawned", async () => {
    _setAuthStatusRunnerForTests(async () => {
      throw new Error("spawn EINVAL");
    });
    expect(await hasClaudeLogin()).toBe(false);
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "token");
    expect(await hasClaudeLogin()).toBe(true);
  });

  it.skipIf(process.platform === "win32")(
    "reads stdout from a real process that exits non-zero",
    async () => {
      const script = path.join(configDir, "claude");
      fs.writeFileSync(script, "#!/bin/sh\necho '{\"loggedIn\": false}'\nexit 1\n", { mode: 0o755 });
      vi.stubEnv("CLAUDE_CODE_PATH", script);
      writeCredentials();
      expect(await hasClaudeLogin()).toBe(false);
    },
  );
});
