// File system routes — this area is owned by the fs/CLI student.
// It holds the PUT /files endpoint built earlier (step 2.2) so they can build on it.
import { Router } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { PROJECT_DIR } from "../config.js";

export const fsRoutes = Router();

// Turn a relative path from the agent into a safe absolute path inside the project
export function safePath(relPath) {
  if (typeof relPath !== "string" || relPath.length === 0) {
    throw new Error("path must be a non-empty string");
  }
  const abs = path.resolve(PROJECT_DIR, relPath);
  if (!abs.startsWith(PROJECT_DIR + path.sep)) {
    throw new Error(`path escapes workspace: ${relPath}`);
  }
  const top = path.relative(PROJECT_DIR, abs).split(path.sep)[0];
  if (["node_modules", ".next", ".git"].includes(top)) {
    throw new Error(`not allowed: ${relPath}`);
  }
  return abs;
}

// Agent sends: { files: [{ path: "app/page.js", content: "..." }] }
fsRoutes.put("/files", async (req, res) => {
  const files = req.body?.files;
  if (!Array.isArray(files) || files.length === 0) {
    return res.status(400).json({ ok: false, error: "body must be { files: [{ path, content }] }" });
  }

  // 1. check every file first — reject the whole batch if any is invalid
  const targets = [];
  try {
    for (const f of files) {
      if (typeof f.content !== "string") throw new Error(`content must be a string: ${f.path}`);
      targets.push([safePath(f.path), f.content]);
    }
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }

  // 2. only then write them
  for (const [abs, content] of targets) {
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, content, "utf8");
  }
  res.json({ ok: true, written: files.map((f) => f.path) });
});
