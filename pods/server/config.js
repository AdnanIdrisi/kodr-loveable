import path from "node:path";

// Two volumes in the pod:
//   sync      (shared with the sync containers)  /sync/repo.bundle      ← whole repo in one file
//   workspace (this container only)              /workspace/project/    ← the cloned Next.js app (git repo)
// The sync init container puts repo.bundle in /sync; we clone it into /workspace/project;
// after every commit we rebuild /sync/repo.bundle and the sync main container uploads it to S3.
export const WORKSPACE = path.resolve(process.env.WORKSPACE || "/workspace");
export const PROJECT_DIR = path.join(WORKSPACE, "project");
export const SYNC_DIR = path.resolve(process.env.SYNC_DIR || "/sync");
export const BUNDLE = path.join(SYNC_DIR, "repo.bundle");

export const NEXT_PORT = Number(process.env.NEXT_PORT || 3000);
export const CONTROL_PORT = Number(process.env.CONTROL_PORT || 8357);
