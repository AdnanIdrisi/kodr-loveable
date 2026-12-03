// Shared runtime state of the mini server.
//   phase: "preparing" (cloning bundle / npm install) → "ready" → "stopping"
export const state = {
  phase: "preparing",
  next: null, // the running next dev child process
};
