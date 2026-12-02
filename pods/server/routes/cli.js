// CLI route: run a small, fixed set of commands inside the user's project.
// The AI agent's CLI tool calls this, e.g. to install a package it just used in code.
//
// Only allow-listed commands run. Arguments are passed straight to the program
// with execFile (no shell), so input like "axios; rm -rf /" can never become a second command.
import { Router } from "express";
import { execFile } from "node:child_process";
import { PROJECT_DIR } from "../config.js";
import { state } from "../lib/state.js";
import { serialized } from "../lib/git.js";

export const cliRoutes = Router();

// npm sub-commands that may run. `run` is limited to scripts that finish by themselves
// (never `dev`/`start`: next dev is already running and owns port 3000).
const NPM_SUBCOMMANDS = {
  install: "packages", i: "packages", add: "packages",
  uninstall: "packages", un: "packages", remove: "packages", rm: "packages",
  ls: "packages", list: "packages", outdated: "packages",
  run: ["lint"],
};
const ALLOWED_FLAGS = new Set([
  "-D", "--save-dev", "-E", "--save-exact", "--save", "-S",
  "--no-audit", "--no-fund", "--depth=0", "--json", "--legacy-peer-deps",
]);
// A registry package name with an optional version: react, @scope/pkg, axios@1.7.2, zod@^3
// No paths, URLs or git sources (those could pull and run arbitrary code from anywhere).
const PACKAGE_SPEC = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(@[\w.^~<>=*| -]{1,50})?$/i;

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_TIMEOUT_MS = 300_000;
const MAX_OUTPUT_CHARS = 20_000;

function validate(command, args) {
  if (command !== "npm") return `command not allowed: ${command} (allowed: npm)`;
  if (!Array.isArray(args) || args.length === 0 || args.length > 20) return "args must be a non-empty array (max 20)";
  if (!args.every((a) => typeof a === "string" && a.length > 0 && a.length <= 214)) return "every arg must be a non-empty string";

  const [sub, ...rest] = args;
  const rule = NPM_SUBCOMMANDS[sub];
  if (!rule) return `npm ${sub} is not allowed (allowed: ${Object.keys(NPM_SUBCOMMANDS).join(", ")})`;

  if (Array.isArray(rule)) {
    if (rest.length !== 1 || !rule.includes(rest[0])) return `npm ${sub} only allows: ${rule.join(", ")}`;
    return null;
  }
  for (const a of rest) {
    if (a.startsWith("-")) {
      if (!ALLOWED_FLAGS.has(a)) return `flag not allowed: ${a}`;
    } else if (!PACKAGE_SPEC.test(a)) {
      return `not a valid package name: ${a}`;
    }
  }
  return null;
}

// Keep only the end of long output (the end is where errors are)
const tail = (text) =>
  text.length > MAX_OUTPUT_CHARS ? `…(truncated)\n${text.slice(-MAX_OUTPUT_CHARS)}` : text;

function run(command, args, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    execFile(
      command,
      args,
      {
        cwd: PROJECT_DIR,
        timeout: timeoutMs,
        maxBuffer: 20 * 1024 * 1024,
        env: { ...process.env, CI: "1", npm_config_fund: "false", npm_config_audit: "false" },
      },
      (err, stdout, stderr) => {
        const timedOut = Boolean(err?.killed && err?.signal);
        const exitCode = err ? (typeof err.code === "number" ? err.code : null) : 0;
        resolve({
          exitCode,
          timedOut,
          stdout: tail(String(stdout ?? "")),
          stderr: tail(String(stderr ?? err?.message ?? "")),
          durationMs: Date.now() - started,
        });
      }
    );
  });
}

// POST /api/cli/exec { command: "npm", args: ["install", "axios"], timeoutMs?: 120000 }
cliRoutes.post("/exec", async (req, res) => {
  if (state.phase !== "ready") {
    return res.status(503).json({ ok: false, error: `project not ready (${state.phase})` });
  }
  const { command, args } = req.body ?? {};
  const problem = validate(command, args);
  if (problem) return res.status(400).json({ ok: false, error: problem });

  const requested = Number(req.body.timeoutMs) || DEFAULT_TIMEOUT_MS;
  const timeoutMs = Math.min(Math.max(requested, 1_000), MAX_TIMEOUT_MS);

  // Run one at a time, together with git operations, so npm never changes
  // package.json in the middle of a commit.
  const result = await serialized(() => run(command, args, timeoutMs));
  res.json({ ok: result.exitCode === 0 && !result.timedOut, command, args, ...result });
});
