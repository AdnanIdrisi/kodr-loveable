import express from "express";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs/promises";

const WORKSPACE = path.resolve(process.env.WORKSPACE || "/workspace");
const NEXT_PORT = 3000;
const CONTROL_PORT = 8357;

let next = null;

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
    return res
      .status(400)
      .json({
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

app.listen(CONTROL_PORT, "0.0.0.0", () => {
  console.log(
    `[mini] control server on :${CONTROL_PORT}, workspace = ${WORKSPACE}`,
  );
  startNext();
});
