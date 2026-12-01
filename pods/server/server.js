import express from "express";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";

const WORKSPACE = path.resolve(process.env.WORKSPACE || "/workspace");
const NEXT_PORT = 3000;
const CONTROL_PORT = 8357;

let next = null;
let shuttingDown = false; // NEW (2.3): true when we stop on purpose

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)); // NEW (2.4)

function startNext() {
  const bin = path.join(WORKSPACE, "node_modules", ".bin", "next");
  next = spawn(bin, ["dev", "-H", "0.0.0.0", "-p", String(NEXT_PORT)], {
    cwd: WORKSPACE,
    stdio: "inherit",
  });
  console.log(`[mini] next dev started (pid ${next.pid})`);

  next.on("exit", (code, signal) => {
    console.log(`[mini] next dev exited (code ${code}, signal ${signal})`);
    next = null;
    // NEW (2.3): unexpected death → exit, so Kubernetes restarts the container
    if (!shuttingDown) {
      console.error(
        "[mini] next dev died unexpectedly, exiting so Kubernetes restarts the container",
      );
      process.exit(1);
    }
  });
}

const app = express();
app.use(express.json({ limit: "5mb" }));

app.get("/health", (req, res) => {
  res.json({ ok: true, next: next ? "running" : "stopped" });
});

function safePath(relPath) {
  if (typeof relPath !== "string" || relPath.length === 0) {
    throw new Error("path must be a non-empty string");
  }
  const abs = path.resolve(WORKSPACE, relPath);
  if (!abs.startsWith(WORKSPACE + path.sep)) {
    throw new Error(`path escapes workspace: ${relPath}`);
  }
  const top = path.relative(WORKSPACE, abs).split(path.sep)[0];
  if (["node_modules", ".next", ".git"].includes(top)) {
    throw new Error(`not allowed: ${relPath}`);
  }
  return abs;
}

app.put("/files", async (req, res) => {
  const files = req.body?.files;
  if (!Array.isArray(files) || files.length === 0) {
    return res.status(400).json({
      ok: false,
      error: "body must be { files: [{ path, content }] }",
    });
  }

  const targets = [];
  try {
    for (const f of files) {
      if (typeof f.content !== "string")
        throw new Error(`content must be a string: ${f.path}`);
      targets.push([safePath(f.path), f.content]);
    }
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }

  for (const [abs, content] of targets) {
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, content, "utf8");
  }
  res.json({ ok: true, written: files.map((f) => f.path) });
});

// NEW (2.4): keep a reference to the server, print our own pid
const server = app.listen(CONTROL_PORT, "0.0.0.0", () => {
  console.log(
    `[mini] control server on :${CONTROL_PORT} (pid ${process.pid}), workspace = ${WORKSPACE}`,
  );
  startNext();
});

// NEW (2.4): stop next dev — SIGTERM up to 3 times (2s apart), then SIGKILL
async function stopNext() {
  if (!next) return;
  const child = next;
  const exited = new Promise((resolve) => child.once("exit", resolve));

  for (let attempt = 1; attempt <= 3; attempt++) {
    console.log(`[mini] SIGTERM to next dev (attempt ${attempt}/3)`);
    child.kill("SIGTERM");
    const stopped = await Promise.race([
      exited.then(() => true),
      sleep(2000).then(() => false),
    ]);
    if (stopped) return;
  }

  console.error("[mini] next dev ignored 3 SIGTERMs, sending SIGKILL");
  child.kill("SIGKILL");
  await exited;
}

// NEW (2.4): graceful shutdown when Kubernetes (SIGTERM) or Ctrl+C (SIGINT) asks
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[mini] ${signal} received, shutting down`);

  setTimeout(() => {
    console.error("[mini] shutdown timed out, forcing exit");
    process.exit(1);
  }, 10_000).unref();

  server.close();
  await stopNext();
  console.log("[mini] next dev stopped, exiting cleanly");
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
