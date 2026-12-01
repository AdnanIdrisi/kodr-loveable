# Preview pod — app container

Each project gets its own pod. This folder is the **app container**: a mini HTTP server
that rebuilds the user's Next.js project from a git bundle, runs `next dev` for the live
preview, and keeps the project's version history (commit / history / restore).

```
Pod: project-<mongoId>
├── sync container (teammate)  init: download bundle from S3 → main: upload bundle on change
├── volume "sync"       (shared: app + sync containers)  /sync/repo.bundle  ← whole repo in one file
├── volume "workspace"  (app container only)              /workspace/project ← Next.js app = git repo
└── app container (this folder)
      node server.js  :8357  ──starts──▶  next dev  :3000
```

| Domain (via router) | Port | Served by |
|---|---|---|
| `<id>.preview.example.com` | 3000 | `next dev` — live preview |
| `<id>.fs.example.com` | 8357 | mini HTTP server |

## Folder layout

```
pods/
├── workspace/        Next.js boilerplate — source of the default bundle
├── server/
│   ├── server.js     core: prepare project, start/supervise next dev, /health, shutdown
│   ├── config.js     paths and ports
│   ├── lib/git.js    git helper, atomic bundle writer, one-at-a-time queue
│   ├── lib/project.js  startup: clone from bundle, npm ci
│   ├── routes/git.js   /commit, /history, /restore
│   └── routes/fs.js    /files (fs/CLI area — owned by another student)
├── Dockerfile
└── pod.yml           test Pod + Service for Docker Desktop Kubernetes
```

The default bundle is created by `backend/scripts/create-default-bundle.js`.

## Startup

1. The sync init container leaves a bundle at `/sync/repo.bundle` (the shared `sync` volume)
   (this project's bundle from S3, or the default Next.js bundle for a new project).
2. The mini server starts listening on 8357 (so `/health` answers during setup).
3. `project/.git` exists → keep it (container restart). Otherwise → `git clone` the bundle.
4. No `node_modules` → `npm ci` (bundles never contain `node_modules`).
5. Start `next dev` on 3000.

No bundle at all → exits with an error (Kubernetes retries).

## API (port 8357)

| Method | Path | Body | Does |
|---|---|---|---|
| GET | `/health` | — | `{ ok, phase: preparing\|ready\|stopping, next: running\|stopped }` |
| POST | `/commit` | `{ "message": "Add login page" }` | `git add -A` + commit, then rebuild the bundle. `{ committed: false }` if nothing changed |
| GET | `/history?limit=50` | — | Commits, newest first: `{ sha, short, message, date }` |
| POST | `/restore` | `{ "commit": "7cda373" }` | Files become exactly that version, saved as a **new** commit (history is never rewritten). Uncommitted edits are auto-saved first. Rebuilds the bundle; reinstalls packages if `package.json` differs |
| PUT | `/files` | `{ "files": [{ "path", "content" }] }` | Write files (fs area) |

Git routes return `503` until the project is ready. Git operations run one at a time.

**Bundle writes are atomic:** written to `repo.bundle.tmp`, then renamed. The sync container
watches the file and only ever sees a complete bundle.

## Lifecycle

- **next dev dies** → the mini server exits (code 1) → Kubernetes restarts the container.
  Next.js itself survives code errors; this only covers its process dying.
- **SIGTERM** (pod deleted) → stop accepting requests → SIGTERM to next dev up to 3 times
  (2 s apart) → SIGKILL if still alive → exit. Always under 10 s.

## Run on a Mac (no Docker)

```bash
# 1. create the default bundle (local only)
node backend/scripts/create-default-bundle.js

# 2. make the two test "volumes" and play the sync init container by hand
mkdir -p ~/kodr-test/workspace ~/kodr-test/sync
cp pods/.dist/repo.bundle ~/kodr-test/sync/repo.bundle

# 3. start the mini server
cd pods/server && npm install
WORKSPACE=~/kodr-test/workspace SYNC_DIR=~/kodr-test/sync node server.js
```

Test:
```bash
curl localhost:8357/health
curl -X PUT localhost:8357/files -H "Content-Type: application/json" \
  -d '{"files":[{"path":"app/page.js","content":"export default function P(){return <button className=\"bg-red-500 p-4\">Login</button>}"}]}'
curl -X POST localhost:8357/commit -H "Content-Type: application/json" -d '{"message":"Red login button"}'
curl localhost:8357/history
curl -X POST localhost:8357/restore -H "Content-Type: application/json" -d '{"commit":"<short sha>"}'
```

Simulate a new pod restoring from S3: stop the server, `rm -rf ~/kodr-test/workspace/project`,
start again → it clones the latest bundle, with full history.

## Run with Docker

```bash
docker build -t kodr-preview:dev ./pods
docker run --rm -p 3000:3000 -p 8357:8357 \
  -v ~/kodr-test/workspace:/workspace -v ~/kodr-test/sync:/sync kodr-preview:dev
```

## Run in Kubernetes (Docker Desktop)

```bash
node backend/scripts/create-default-bundle.js
kubectl create configmap default-bundle --from-file=repo.bundle=pods/.dist/repo.bundle
docker build -t kodr-preview:dev ./pods
kubectl apply -f pods/pod.yml
kubectl get pods -w                                   # wait for READY 1/1
kubectl port-forward svc/project-test 3000:3000 8357:8357
```
`pod.yml` uses a small busybox init container that copies the bundle from the ConfigMap into the `sync` volume —
a stand-in for the sync init container until it is integrated.

## Default bundle (backend)

```bash
node backend/scripts/create-default-bundle.js            # → pods/.dist/repo.bundle
S3_BUCKET=<bucket> AWS_REGION=<region> node backend/scripts/create-default-bundle.js --upload
```
Uploads to `s3://$S3_BUCKET/defaults/nextjs.bundle` (override with `DEFAULT_BUNDLE_KEY`).
`--upload` needs the AWS SDK: `npm install --no-save @aws-sdk/client-s3` in `backend/`
(`--no-save` installs it without changing the faculty's `package.json`).
