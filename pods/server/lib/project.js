import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { PROJECT_DIR, BUNDLE } from "../config.js";
import { cloneFromBundle, PROJECT_GIT_DIR } from "./git.js";

const execFileP = promisify(execFile);
const exists = (p) => fs.access(p).then(() => true, () => false);

// Install dependencies. Bundles never contain node_modules, so this runs after every clone.
// clean=true  → npm ci: exact versions from package-lock.json (fresh install, wipes node_modules)
// clean=false → npm install: updates node_modules in place (used while next dev is running)
export async function installDependencies({ clean = true } = {}) {
  const hasLock = await exists(path.join(PROJECT_DIR, "package-lock.json"));
  const cmd = clean && hasLock ? "ci" : "install";
  const args = [cmd, "--no-audit", "--no-fund"];
  console.log(`[mini] running npm ${args[0]}...`);
  await execFileP("npm", args, { cwd: PROJECT_DIR, maxBuffer: 50 * 1024 * 1024 });
  console.log("[mini] dependencies installed");
}

// Get the project ready before next dev starts.
// The sync container runs first (as an init container) and always leaves a bundle in .sync/:
// this project's bundle from S3, or the default Next.js bundle for a new project.
export async function prepareProject() {
  if (await exists(PROJECT_GIT_DIR)) {
    // Only the container restarted; the volume (and the repo in it) survived.
    console.log("[mini] project already in volume");
  } else if (await exists(BUNDLE)) {
    console.log("[mini] restoring project from bundle");
    await fs.rm(PROJECT_DIR, { recursive: true, force: true }); // clear any half-finished earlier attempt
    await cloneFromBundle();
  } else {
    throw new Error(
      `no bundle at ${BUNDLE} — the sync init container should have placed one (project or default bundle)`
    );
  }

  if (!(await exists(path.join(PROJECT_DIR, "node_modules")))) {
    await installDependencies();
  }
}
