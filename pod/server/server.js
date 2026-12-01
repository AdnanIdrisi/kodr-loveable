import express from "express";
import { spawn } from "node:child_process";
import path from "node:path";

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

app.listen(CONTROL_PORT, "0.0.0.0", () => {
  console.log(
    `[mini] control server on :${CONTROL_PORT}, workspace = ${WORKSPACE}`,
  );
  startNext();
});
