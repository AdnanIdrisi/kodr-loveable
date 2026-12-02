// One-time script: pack the Next.js boilerplate (pods/workspace) into a git bundle.
// This bundle is the DEFAULT bundle: the starting point for every brand-new project.
// Uploading it to S3 (templates/nextjs/repo.bundle, the key the sync container reads
// for new projects) is done on the sync side (Adnan, pods/sync-container).
//
// Usage (from the repo root):
//   node backend/scripts/create-default-bundle.js                  → pods/.dist/repo.bundle
//   node backend/scripts/create-default-bundle.js --out ./x.bundle → custom output path
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, "../..");
const TEMPLATE_DIR = path.join(REPO_ROOT, "pods", "workspace");
const SKIP = new Set(["node_modules", ".next", ".git", ".DS_Store"]);

const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "Kodr Agent",
  GIT_AUTHOR_EMAIL: "agent@kodr.local",
  GIT_COMMITTER_NAME: "Kodr Agent",
  GIT_COMMITTER_EMAIL: "agent@kodr.local",
};

function parseArgs(argv) {
  const args = { out: path.join(REPO_ROOT, "pods", ".dist", "repo.bundle") };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") args.out = path.resolve(argv[++i]);
  }
  return args;
}

async function createBundle(outFile) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "kodr-default-"));
  const git = (...a) => execFileP("git", a, { cwd: tmpDir, env: GIT_ENV });
  try {
    // 1. copy the boilerplate, without node_modules / build cache / git data
    await fs.cp(TEMPLATE_DIR, tmpDir, {
      recursive: true,
      filter: (src) => !SKIP.has(path.basename(src)),
    });

    // 2. make it a git repo with one commit
    await git("init", "--quiet", "-b", "main");
    await git("add", "-A");
    await git("commit", "--quiet", "-m", "Initial Next.js boilerplate");

    // 3. pack the repo into one file, and check it is valid
    await fs.mkdir(path.dirname(outFile), { recursive: true });
    await git("bundle", "create", outFile, "--all");
    await git("bundle", "verify", outFile);

    const { stdout: files } = await git("ls-files");
    const { size } = await fs.stat(outFile);
    console.log(`[bundle] created ${outFile} (${(size / 1024).toFixed(1)} KB, ${files.trim().split("\n").length} files)`);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

const args = parseArgs(process.argv.slice(2));
try {
  await createBundle(args.out);
} catch (err) {
  console.error("[bundle] failed:", err.message);
  process.exitCode = 1;
}
