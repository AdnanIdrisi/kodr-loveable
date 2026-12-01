import path from "node:path";

// The shared volume (emptyDir). The sync container and this container both mount it.
//   /workspace/project/              ← the Next.js app = a git repo (next dev runs here)
//   /workspace/.sync/project.bundle  ← the whole repo packed into one file (sync uploads it to S3)
export const WORKSPACE = path.resolve(process.env.WORKSPACE || "/workspace");
export const PROJECT_DIR = path.join(WORKSPACE, "project");
export const SYNC_DIR = path.join(WORKSPACE, ".sync");
export const BUNDLE = path.join(SYNC_DIR, "project.bundle");

export const NEXT_PORT = Number(process.env.NEXT_PORT || 3000);
export const CONTROL_PORT = Number(process.env.CONTROL_PORT || 8357);
