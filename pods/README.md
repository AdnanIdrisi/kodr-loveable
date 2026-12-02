# Preview Pod — App Container

This folder builds the **app container** that runs inside every project's **preview pod** in Kodr Loveable, a Lovable-style AI website builder.

When a user builds a website by chatting with the AI, this container:

1. **Rebuilds the user's Next.js project** from a saved copy (a *git bundle*).
2. **Runs a live preview** of the site with `next dev`, so changes appear in the browser within a second.
3. **Keeps a version history** of every change, so the user can go back to any earlier version ("the red button was better, go back").
4. **Runs safe CLI commands** for the AI, such as `npm install axios` when the code needs a new package.

> **In one sentence:** the AI edits files, the preview updates live, every finished change is saved as a version, and the whole history is packed into one file that gets backed up to S3.

---

## Contents

1. [The big picture](#1-the-big-picture)
2. [Key ideas, explained simply](#2-key-ideas-explained-simply)
3. [What happens, step by step](#3-what-happens-step-by-step)
4. [Folder layout](#4-folder-layout)
5. [API reference](#5-api-reference)
6. [Configuration](#6-configuration)
7. [Run it yourself](#7-run-it-yourself)
8. [Try the features (walkthrough)](#8-try-the-features-walkthrough)
9. [The default bundle](#9-the-default-bundle)
10. [Design decisions (why it works this way)](#10-design-decisions-why-it-works-this-way)
11. [How the other parts connect](#11-how-the-other-parts-connect)
12. [Troubleshooting](#12-troubleshooting)
13. [Status and limitations](#13-status-and-limitations)
14. [What has been built (change history)](#14-what-has-been-built-change-history)

---

## 1. The big picture

Every project a user opens gets its **own pod** (a small group of containers in Kubernetes). This folder is one of the containers in that pod.

```mermaid
flowchart LR
  U[User's browser] -->|abc123.preview.example.com| R[Router]
  A[AI agent in backend] -->|abc123.fs.example.com| R
  R -->|port 3000| N
  R -->|port 8357| M
  subgraph Pod["Pod: project-abc123"]
    subgraph App["App container (this folder)"]
      M[Mini HTTP server :8357] -->|starts & supervises| N[next dev :3000]
    end
    S[Sync container<br/>teammate's part]
    V1[(volume: sync<br/>/sync/repo.bundle)]
    V2[(volume: workspace<br/>/workspace/project)]
    M --- V1
    M --- V2
    N --- V2
    S --- V1
  end
  S <-->|download / upload| S3[(Amazon S3)]
```

Text version:

```
Pod: project-<mongoId>
├── sync container (teammate)    init: download bundle from S3 → main: upload bundle when it changes
├── volume "sync"      (shared by both containers)   /sync/repo.bundle    ← whole project history in one file
├── volume "workspace" (app container only)          /workspace/project   ← the Next.js app (a git repo)
└── app container (this folder)
      node server.js  :8357   ──starts──▶   next dev  :3000
```

| Address (through the router) | Port | What answers |
|---|---|---|
| `<projectId>.preview.example.com` | **3000** | `next dev`: the live preview the user sees |
| `<projectId>.fs.example.com` | **8357** | the mini HTTP server: files, CLI commands, commits, history, restore |

---

## 2. Key ideas, explained simply

| Term | What it means here |
|---|---|
| **Pod** | A small group of containers that Kubernetes runs together on one machine. They can share folders (volumes). One pod per open project. |
| **Container** | A packaged, isolated program with everything it needs (Node, git, our code). Built from the `Dockerfile`. |
| **Volume** | A folder that containers in a pod can share. We use two `emptyDir` volumes: they start empty and live as long as the pod. |
| **Mini HTTP server** | Our Node.js/Express server (`server/server.js`). It prepares the project, starts `next dev`, and exposes the API on port 8357. |
| **`next dev`** | Next.js's development server. It shows the website and **hot reloads**: when a file changes, the page updates without a refresh. |
| **Git repo** | The user's project folder is a git repository, so every saved change is a *commit* (a version) that we can go back to. |
| **Git bundle** | The **entire** git repo (all files, all versions) packed into **one file**: `repo.bundle`. Easy to upload and download. `git clone repo.bundle` rebuilds the full project with its history. |
| **Default bundle** | A bundle containing only the empty Next.js starter. Every new project starts from it. |
| **Sync container** | A teammate's container. Before our container starts, it downloads the bundle from S3 into `/sync`. While the pod runs, it uploads the bundle back to S3 whenever it changes. |
| **Init container** | A container that runs to completion **before** the main containers start. The sync container's download step runs this way, so the bundle is always ready when our server starts. |

---

## 3. What happens, step by step

### 3.1 A project is opened (pod starts)

1. **Sync init container** downloads this project's bundle from S3 into `/sync/repo.bundle`.
   For a brand-new project there is no saved bundle, so it downloads the **default bundle** instead.
2. **Our server starts** and immediately listens on port 8357, so the health check answers while setup is still running.
3. **Restore the project:**
   - If `/workspace/project/.git` already exists, the container was just restarted. Keep it as is.
   - Otherwise, run `git clone /sync/repo.bundle /workspace/project`, which brings back every file and the full history.
4. **Install packages:** if `node_modules` is missing, run `npm ci` (exact versions from `package-lock.json`). Bundles never contain `node_modules`, so this runs after every fresh clone.
5. **Start `next dev`** on port 3000. The preview is now live.

If there is no bundle at all, the server prints a clear error and exits. Kubernetes then restarts it and tries again.

### 3.2 The AI changes the website

1. The AI agent sends the new file contents (`PUT /api/fs/files`).
2. The files are written into `/workspace/project`.
3. `next dev` notices the change and **hot reloads**. The user sees the update in about a second, with no refresh.

### 3.2b The AI needs a new package

1. The AI writes code that uses, say, `axios`.
2. Its CLI tool calls `POST /api/cli/exec` with `{ "command": "npm", "args": ["install", "axios"] }`.
3. The server checks the command is allowed and runs it in the project folder. `package.json` and `node_modules` are updated, and `next dev` picks the package up.
4. The result (exit code and output) goes back to the AI, so it can react to errors.

### 3.3 A change is finished → save a version

1. The backend calls `POST /api/git/commit` with a message, e.g. `"Add login page"`.
2. The server runs `git add -A` and `git commit`. That's a new version.
3. The server **rebuilds `/sync/repo.bundle`**.
4. The sync container sees the new bundle and uploads it to S3. The work is now safe even if the pod disappears.

One commit = one finished user request, not one per file, so the history reads like the user's requests.

### 3.4 The user wants an older version back

1. `GET /api/git/history` lists all versions, newest first.
2. `POST /api/git/restore` with a version's id makes every file exactly like that version.
3. The restore is saved as a **new commit**: `v1 → v2 → v3 → "Restore to v2"`. Nothing is deleted, so the user can change their mind again.
4. Unsaved edits are auto-committed first, so nothing is lost. The bundle is rebuilt, and if that version used different packages, they are reinstalled.

### 3.5 Something goes wrong, or the pod stops

| Situation | What happens |
|---|---|
| The AI writes broken code | `next dev` shows an error in the preview but keeps running. It recovers when the code is fixed. |
| The `next dev` process itself dies | The server exits with code 1. Kubernetes restarts the container, and the project is still in the `workspace` volume, so it comes back quickly. |
| The pod is deleted (e.g. idle for 15 minutes) | Kubernetes sends **SIGTERM**. The server stops accepting requests, asks `next dev` to stop (SIGTERM up to 3 times, 2 s apart), force-kills it with **SIGKILL** if needed, and exits, always within 10 seconds. The latest bundle is already in S3. |
| The user reopens the project later | A new pod starts. The sync init container downloads the latest bundle, and everything comes back with full history. |

---

## 4. Folder layout

```
pods/
├── workspace/            The Next.js starter app (boilerplate). Source of the default bundle.
├── server/               The mini HTTP server (Node.js + Express 5, JavaScript ES modules)
│   ├── server.js         Core: prepare project, start/supervise next dev, /health, shutdown
│   ├── config.js         Paths and ports (read from environment variables)
│   ├── lib/
│   │   ├── auth.js       Token check (JWT) and CORS for port 8357
│   │   ├── git.js        Runs git safely, writes the bundle atomically, one git operation at a time
│   │   ├── project.js    Startup: clone from the bundle, npm ci
│   │   └── state.js      Shared state: phase (preparing / ready / stopping), next dev process
│   ├── routes/
│   │   ├── git.js        POST /api/git/commit, GET /api/git/history, POST /api/git/restore
│   │   ├── cli.js        POST /api/cli/exec (allow-listed npm commands)
│   │   └── fs.js         GET /api/fs/files, GET /api/fs/tree, PUT /api/fs/files, DELETE /api/fs/files
│   └── scripts/
│       └── make-token.js Creates a test token
├── Dockerfile            Builds the container image (Node 22 + git + tini)
├── .dockerignore         Keeps node_modules, the boilerplate and build output out of the image
├── pod.yml               A test Pod + Service for Docker Desktop Kubernetes
├── test-k8s.sh           One command: build, deploy and test the pod in Kubernetes
└── README.md             This file

backend/scripts/create-default-bundle.js   One-time script that creates the default bundle
```

---

## 5. API reference

All endpoints are on port **8357** and use JSON.

### All endpoints at a glance

Endpoints are grouped under prefixes: **`/api/git`** (versions), **`/api/fs`** (files) and **`/api/cli`** (commands). `/health` stays at the root because Kubernetes probes call it without a token. Unknown paths return a JSON `404`.

| Area | Method | Path | What it does | Token? |
|---|---|---|---|---|
| Health | `GET` | `/health` | Is the server alive? Phase: preparing / ready / stopping | No |
| Files | `GET` | `/api/fs/tree?path=app` | List files (recursive) | Yes |
| Files | `GET` | `/api/fs/files?path=app/page.js` | Read one file | Yes |
| Files | `PUT` | `/api/fs/files` | Write one or more files (creates folders) | Yes |
| Files | `DELETE` | `/api/fs/files` | Delete files or folders | Yes |
| CLI | `POST` | `/api/cli/exec` | Run an allowed npm command (install, uninstall, ls, outdated, run lint) | Yes |
| Versions | `POST` | `/api/git/commit` | Save all changes as a version, rebuild the bundle | Yes |
| Versions | `GET` | `/api/git/history?limit=50` | List versions, newest first | Yes |
| Versions | `POST` | `/api/git/restore` | Bring back an earlier version as a new commit | Yes |

A typical AI turn: `GET /api/fs/tree` → `GET /api/fs/files` → `PUT /api/fs/files` (preview updates) → `POST /api/cli/exec` if a package is needed → `POST /api/git/commit` once the request is finished.

### Authentication (every endpoint except `/health`)

Port 8357 is reachable from outside through `<projectId>.fs.example.com`, so every request must carry a **token**:
```
Authorization: Bearer <token>
```
The token is a **JWT** that the main backend signs with a shared secret (`PREVIEW_TOKEN_SECRET`, algorithm HS256). It must contain:

| Claim | Value |
|---|---|
| `projectId` | this pod's project (its MongoDB id), must equal the pod's `PROJECT_ID` |
| `aud` | `"kodr-preview"` |
| `exp` | an expiry time (e.g. 1 hour) |

How the backend creates one (it already uses `jsonwebtoken`):
```js
import jwt from "jsonwebtoken";
const token = jwt.sign({ projectId }, process.env.PREVIEW_TOKEN_SECRET, {
  algorithm: "HS256", audience: "kodr-preview", expiresIn: "1h",
});
```
For testing by hand: `PREVIEW_TOKEN_SECRET=<secret> node pods/server/scripts/make-token.js <projectId> 1h`

| Problem | Response |
|---|---|
| No token | `401` `missing token` |
| Wrong secret, expired, wrong audience, broken token | `401` `invalid token: …` |
| Valid token for a **different** project | `403` `token is for a different project` |

**CORS:** a browser page on another origin (the main app) may call this server only if its origin is listed in `ALLOWED_ORIGINS`. Preflight `OPTIONS` requests from listed origins get `204` with the CORS headers; others get `403`. There is never a `*` wildcard.

All `curl` examples below leave the header out for readability. Add `-H "Authorization: Bearer $TOKEN"`, or run the server with `AUTH_DISABLED=1` for local development.

### `GET /health`
Is the server alive, and how far along is it?
```json
{ "ok": true, "phase": "ready", "next": "running" }
```
- `phase`: `preparing` (cloning or installing) → `ready` → `stopping`
- `next`: `running` or `stopped`

Kubernetes calls this to check the container is alive. It answers during setup too.

### `POST /api/git/commit`
Save all current changes as a new version, then rebuild the bundle.
```bash
curl -X POST localhost:8357/api/git/commit -H "Content-Type: application/json" \
  -d '{"message":"Add login page"}'
```
```json
{ "ok": true, "committed": true, "sha": "7cda373" }
```
If nothing changed: `{ "ok": true, "committed": false }`.

### `GET /api/git/history?limit=50`
List versions, newest first (default 50, max 500).
```json
{ "ok": true, "commits": [
  { "sha": "2b4065b2f5…", "short": "2b4065b", "message": "Make button green", "date": "2026-12-01T13:41:39+05:30" },
  { "sha": "7cda3733fb…", "short": "7cda373", "message": "Add login page",    "date": "2026-12-01T13:41:39+05:30" },
  { "sha": "25f7486639…", "short": "25f7486", "message": "Initial Next.js boilerplate", "date": "…" }
]}
```

### `POST /api/git/restore`
Bring back an earlier version, saved as a new commit.
```bash
curl -X POST localhost:8357/api/git/restore -H "Content-Type: application/json" \
  -d '{"commit":"7cda373"}'
```
```json
{ "ok": true, "restored": true, "sha": "188849e", "from": "7cda373", "depsChanged": false }
```
- Already at that version: `{ "ok": true, "restored": false, "reason": "already at that version" }`
- Unknown version: `404`. Not a valid id: `400`.

### File-system endpoints

All paths are **relative to the project root** (`app/page.js`, not `/workspace/project/app/page.js`). Paths that leave the project (`../`) or point into `node_modules/`, `.next/` or `.git/` are rejected with `400`.

#### `GET /api/fs/tree?path=app`
List files (recursively). `path` is optional; without it, the whole project is listed. `node_modules`, `.next` and `.git` are skipped. At most 2,000 entries (`truncated: true` if cut).
```bash
curl "localhost:8357/api/fs/tree?path=app"
```
```json
{ "ok": true, "files": ["app/favicon.ico", "app/globals.css", "app/layout.js", "app/page.js"], "truncated": false }
```

#### `GET /api/fs/files?path=app/page.js`
Read one file (UTF-8, max 1 MB).
```bash
curl "localhost:8357/api/fs/files?path=app/layout.js"
```
```json
{ "ok": true, "path": "app/layout.js", "size": 624, "content": "import { Geist } ..." }
```
`404` if it doesn't exist, `400` if it's a folder (use `/api/fs/tree`), `413` if larger than 1 MB.

#### `PUT /api/fs/files`
Write one or more files into the project.
```bash
curl -X PUT localhost:8357/api/fs/files -H "Content-Type: application/json" \
  -d '{"files":[{"path":"app/page.js","content":"export default function P(){return <h1>Hi</h1>}"}]}'
```
```json
{ "ok": true, "written": ["app/page.js"] }
```
Folders are created as needed (`app/about/page.js` creates `app/about/`). **All-or-nothing:** if any file in the batch is invalid, nothing is written.

#### `DELETE /api/fs/files`
Delete files or whole folders.
```bash
curl -X DELETE localhost:8357/api/fs/files -H "Content-Type: application/json" \
  -d '{"paths":["app/about","app/old.js"]}'
```
```json
{ "ok": true, "deleted": ["app/about"], "notFound": ["app/old.js"] }
```
All paths are checked first; if any is invalid, nothing is deleted. Paths that don't exist are listed in `notFound` (not an error).

### `POST /api/cli/exec` (CLI)
Run an allow-listed command in the project folder (`/workspace/project`).
```bash
curl -X POST localhost:8357/api/cli/exec -H "Content-Type: application/json" \
  -d '{"command":"npm","args":["install","axios"]}'
```
```json
{ "ok": true, "command": "npm", "args": ["install", "axios"], "exitCode": 0, "timedOut": false,
  "stdout": "added 3 packages in 1s", "stderr": "", "durationMs": 1240 }
```

**Body**

| Field | Required | Meaning |
|---|---|---|
| `command` | yes | Only `"npm"` |
| `args` | yes | Array of strings, e.g. `["install", "axios"]` (max 20) |
| `timeoutMs` | no | Default 120000 (2 min), max 300000 (5 min) |

**What is allowed**

| npm sub-command | Allowed arguments |
|---|---|
| `install` / `i` / `add` | registry package names with optional version (`axios`, `@scope/pkg`, `zod@^3`) and flags below |
| `uninstall` / `un` / `remove` / `rm` | package names |
| `ls` / `list` / `outdated` | package names (optional) |
| `run` | only `lint` |

Allowed flags: `-D`, `--save-dev`, `-E`, `--save-exact`, `-S`, `--save`, `--no-audit`, `--no-fund`, `--depth=0`, `--json`, `--legacy-peer-deps`.

**Not allowed** (returns `400` with the reason): any other program (`rm`, `node`, `sh`, …), other npm sub-commands (`publish`, `exec`, …), `npm run dev` / `start` (next dev is already running on 3000), packages from paths, URLs or git (`../x`, `git+https://…`), and anything containing shell characters (`;`, `&&`, `|`).

**Result**
- `ok` is `true` only if the command exited with code 0 and didn't time out. A failing command still returns HTTP 200 with `ok: false`, its `exitCode` and `stderr`, so the AI can read the error.
- `stdout` / `stderr` keep the last 20,000 characters.
- Commands run **one at a time**, together with git operations, so `npm install` never changes `package.json` in the middle of a commit.
- After installing, call `/api/git/commit` so the new `package.json` is saved in the version history.

### Errors
- `401` / `403` without a valid token for this project (see Authentication).
- `400` for invalid input, including a body that isn't valid JSON.
- `503` from every endpoint except `/health` while the project is still being prepared.
- `500` with `{ "ok": false, "error": "…" }` if something unexpected fails. The server keeps running.

---

## 6. Configuration

Set with environment variables. The Docker image and `pod.yml` already set them.

| Variable | Default | Meaning |
|---|---|---|
| `WORKSPACE` | `/workspace` | The app container's own volume. The project is cloned into `WORKSPACE/project`. |
| `SYNC_DIR` | `/sync` | The shared `sync` volume. The bundle is `SYNC_DIR/repo.bundle`. |
| `NEXT_PORT` | `3000` | Port for `next dev` (the preview). |
| `CONTROL_PORT` | `8357` | Port for the mini HTTP server. |
| `PROJECT_ID` | — (**required**) | This pod's project id. Tokens must be for this project. |
| `PREVIEW_TOKEN_SECRET` | — (**required**, ≥ 32 chars) | Secret shared with the backend to verify tokens. In Kubernetes it comes from a Secret. |
| `ALLOWED_ORIGINS` | empty | Comma-separated browser origins allowed by CORS, e.g. `https://example.com,http://localhost:5173`. |
| `AUTH_DISABLED` | unset | `1` turns the token check off. **Local development only.** |

The server **refuses to start** without `PROJECT_ID` and a valid `PREVIEW_TOKEN_SECRET`, unless `AUTH_DISABLED=1`. A forgotten setting can never leave the API open by accident.

---

## 7. Run it yourself

You need **Node.js 22**, **git**, and, for the container options, **Docker Desktop**.

> **Windows users:** the commands below use bash syntax (macOS, Linux, **Git Bash** or **WSL**). For PowerShell versions of the Docker and Kubernetes steps, see [Running on Windows](#running-on-windows) at the end of this section.

All commands start from the **repo root** (the folder containing `backend/`, `frontend/` and `pods/`).

### Option A: directly with Node (fastest for development)

```bash
# 1. Create the default bundle → pods/.dist/repo.bundle
node backend/scripts/create-default-bundle.js

# 2. Make two test folders standing in for the two volumes,
#    and put the bundle where the sync init container would
mkdir -p ~/kodr-test/workspace ~/kodr-test/sync
cp pods/.dist/repo.bundle ~/kodr-test/sync/

# 3. Install the server's packages and start it
cd pods/server
npm install
AUTH_DISABLED=1 WORKSPACE=~/kodr-test/workspace SYNC_DIR=~/kodr-test/sync node server.js
```
`AUTH_DISABLED=1` skips the token check so the walkthrough curls work as written. To test with auth instead, start it with `PROJECT_ID=test PREVIEW_TOKEN_SECRET=<32+ chars>` and create a token with `scripts/make-token.js`.
Wait for `✓ Ready`, then open **http://localhost:3000**. Stop with **Ctrl+C**.

### Option B: with Docker (same as the real container)

```bash
node backend/scripts/create-default-bundle.js
mkdir -p ~/kodr-docker/workspace ~/kodr-docker/sync
cp pods/.dist/repo.bundle ~/kodr-docker/sync/

docker build -t kodr-preview:dev ./pods
docker run --rm -p 3000:3000 -p 8357:8357 \
  -v ~/kodr-docker/workspace:/workspace \
  -v ~/kodr-docker/sync:/sync \
  -e AUTH_DISABLED=1 \
  kodr-preview:dev
```
Use **new, empty folders** for Docker. Don't reuse the Option A folders: their `node_modules` were installed for your OS, and the container runs Linux.

### Option C: in Kubernetes (Docker Desktop)

Turn on Kubernetes in Docker Desktop (Settings → Kubernetes), then run **one script** from the repo root:
```bash
./pods/test-k8s.sh             # keeps the pod running afterwards
./pods/test-k8s.sh --cleanup   # removes everything afterwards
```
It creates the bundle, builds the image, creates the ConfigMap (bundle) and a Secret (random token key), starts the pod, waits until it's ready, port-forwards 3000 and 8357, and then **checks**: `/health`, that requests without a token get `401`, listing files with a token, writing a file, the preview showing the change, a commit, the bundle in the `sync` volume containing that commit, and the history. Each check prints ✔ or ✘.

By hand, the same steps are:
```bash
node backend/scripts/create-default-bundle.js
kubectl create configmap default-bundle --from-file=repo.bundle=pods/.dist/repo.bundle
kubectl create secret generic preview-token --from-literal=secret=$(openssl rand -hex 32)
docker build -t kodr-preview:dev ./pods
kubectl apply -f pods/pod.yml
kubectl get pods -w                                     # wait for READY 1/1
kubectl port-forward svc/project-test 3000:3000 8357:8357
```
`pod.yml` uses a small **busybox** init container that copies the bundle from the ConfigMap into the `sync` volume. It stands in for the real sync init container until that is integrated.

Clean up: `kubectl delete -f pods/pod.yml && kubectl delete configmap/default-bundle secret/preview-token`

### Running on Windows

Docker Desktop for Windows runs the same Linux containers as on macOS, so **the image, the pod and the API behave exactly the same**. Only the commands you type differ.

| What | Windows | Notes |
|---|---|---|
| Default bundle script | ✅ PowerShell | Plain Node + git |
| Docker (Option B) | ✅ PowerShell | Commands below |
| Kubernetes by hand (Option C) | ✅ PowerShell | Commands below |
| `./pods/test-k8s.sh` | ✅ in **Git Bash** or **WSL** | It's a bash script |
| Server directly with Node (Option A) | ⚠️ **WSL only** | In native Windows, Node starts `next` and `npm` through `.cmd` launchers that need a shell, which this server deliberately never uses (no shell = no command injection). Use WSL, or Docker |

You need **Docker Desktop** (with the WSL 2 backend), **Node.js 22** and **Git for Windows**.

**Docker in PowerShell** (from the repo root):
```powershell
node backend\scripts\create-default-bundle.js
New-Item -ItemType Directory -Force "$HOME\kodr-docker\sync" | Out-Null
Copy-Item pods\.dist\repo.bundle "$HOME\kodr-docker\sync\"

docker build -t kodr-preview:dev .\pods
docker run --rm -p 3000:3000 -p 8357:8357 `
  -v kodr-ws:/workspace `
  -v "${HOME}\kodr-docker\sync:/sync" `
  -e AUTH_DISABLED=1 `
  kodr-preview:dev
```
- The backtick `` ` `` continues a line in PowerShell (like `\` in bash).
- `kodr-ws` is a **Docker volume** (a name, not a folder). On Windows, project files in a Docker volume are much faster than in a shared Windows folder, and `npm ci` runs inside the container anyway. Remove it later with `docker volume rm kodr-ws`.

**Calling the API from PowerShell:** use `Invoke-RestMethod` (or `curl.exe`, not `curl`, which is an alias for a different command in Windows PowerShell 5):
```powershell
Invoke-RestMethod http://localhost:8357/health
Invoke-RestMethod -Method Put http://localhost:8357/api/fs/files -ContentType application/json `
  -Body '{"files":[{"path":"app/page.js","content":"export default function P(){return <h1>Hi from Windows</h1>}"}]}'
Invoke-RestMethod -Method Post http://localhost:8357/api/git/commit -ContentType application/json -Body '{"message":"Hi from Windows"}'
Invoke-RestMethod http://localhost:8357/api/git/history
```
With auth on, add `-Headers @{ Authorization = "Bearer $token" }`, where the token comes from:
```powershell
$env:PREVIEW_TOKEN_SECRET = "<same 32+ character secret as the server>"
$token = node pods\server\scripts\make-token.js test 1h
```

**Kubernetes in PowerShell** (Docker Desktop → Settings → Kubernetes → Enable):
```powershell
node backend\scripts\create-default-bundle.js
kubectl create configmap default-bundle --from-file=repo.bundle=pods/.dist/repo.bundle
$secret = -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
kubectl create secret generic preview-token --from-literal=secret=$secret
docker build -t kodr-preview:dev .\pods

# Only if Docker Desktop's Kubernetes runs in "kind" mode (node name: desktop-control-plane):
docker save -o kodr-preview.tar kodr-preview:dev
docker cp kodr-preview.tar desktop-control-plane:/kodr-preview.tar
docker exec desktop-control-plane ctr -n k8s.io images import /kodr-preview.tar

kubectl apply -f pods/pod.yml
kubectl get pods -w
kubectl port-forward svc/project-test 3000:3000 8357:8357
```
`docker save` writes to a file here instead of a pipe, because Windows PowerShell 5 pipes treat data as text and would corrupt the image. Check your node name with `kubectl get nodes`.

**Line endings:** Git for Windows can convert files to Windows line endings (CRLF), which breaks bash scripts (`$'\r': command not found`). `pods/.gitattributes` forces `.sh` files to keep Linux line endings, so `test-k8s.sh` works in Git Bash and WSL after cloning.

---

## 8. Try the features (walkthrough)

With the server running (any option above), open http://localhost:3000, and in a **second terminal**:

```bash
# 1. Change the page: the browser updates by itself
curl -X PUT localhost:8357/api/fs/files -H "Content-Type: application/json" \
  -d '{"files":[{"path":"app/page.js","content":"export default function P(){return <button className=\"bg-red-500 p-4 text-white\">Login</button>}"}]}'

# 2. Save it as a version (the bundle is rebuilt)
curl -X POST localhost:8357/api/git/commit -H "Content-Type: application/json" -d '{"message":"Red login button"}'

# 3. Make it green and save again
curl -X PUT localhost:8357/api/fs/files -H "Content-Type: application/json" \
  -d '{"files":[{"path":"app/page.js","content":"export default function P(){return <button className=\"bg-green-500 p-4 text-white\">Login</button>}"}]}'
curl -X POST localhost:8357/api/git/commit -H "Content-Type: application/json" -d '{"message":"Green login button"}'

# 4. See the history
curl localhost:8357/api/git/history

# 5. Go back to the red version (use its "short" id from step 4)
curl -X POST localhost:8357/api/git/restore -H "Content-Type: application/json" -d '{"commit":"<red short id>"}'
```
After step 5 the button is red again, and the history has a new "Restore to …" commit on top.

**Simulate a brand-new pod restoring from S3:** stop the server, delete the project but keep the bundle (`rm -rf ~/kodr-test/workspace/project`), and start again. It clones the bundle and the full history is back.

---

## 9. The default bundle

`backend/scripts/create-default-bundle.js` is run **once** (or whenever the starter app changes):

1. Copies the boilerplate from `pods/workspace` (without `node_modules`, `.next`, `.git`).
2. Makes it a git repo with one commit: *"Initial Next.js boilerplate"*.
3. Packs it into `pods/.dist/repo.bundle` and checks the bundle is valid.
4. With `--upload`, uploads it to S3 so the sync init container can download it for new projects.

```bash
node backend/scripts/create-default-bundle.js                    # create locally
node backend/scripts/create-default-bundle.js --out ./my.bundle  # custom output path

# upload to S3 (needs the AWS SDK; --no-save keeps backend/package.json unchanged)
cd backend && npm install --no-save @aws-sdk/client-s3 && cd ..
S3_BUCKET=<bucket> AWS_REGION=<region> node backend/scripts/create-default-bundle.js --upload
```
It uploads to `s3://$S3_BUCKET/defaults/nextjs.bundle` (change with `DEFAULT_BUNDLE_KEY`), then **checks** that S3 has the object with the right size. AWS credentials come from the usual places: env vars, `~/.aws` (e.g. `AWS_PROFILE=default`), or the pod's IAM role.

**Without AWS (MinIO or any S3-compatible server):** set `S3_ENDPOINT`:
```bash
docker run -d -p 9000:9000 -e MINIO_ROOT_USER=minio -e MINIO_ROOT_PASSWORD=minio12345 minio/minio server /data
# create a bucket "kodr" in the MinIO console (http://localhost:9000) or with any S3 tool, then:
AWS_ACCESS_KEY_ID=minio AWS_SECRET_ACCESS_KEY=minio12345 S3_ENDPOINT=http://localhost:9000 \
  S3_BUCKET=kodr node backend/scripts/create-default-bundle.js --upload
```

---

## 10. Design decisions (why it works this way)

**Why a mini server inside the pod, instead of the backend editing files directly?**
The backend runs in a different pod and can't reach this pod's files. A small API next to the files is fast, can check every path, and can restart `next dev`.

**Why `next dev` and not a production build?**
Live preview needs hot reload. A production build means a full rebuild (10–60 s) on every change; `next dev` recompiles only the changed file in about a second.

**Why are the server and `next dev` in the same container?**
The server must start and stop `next dev`. A process can only control its own child process, and a process in another container isn't its child.

**Why a git bundle instead of uploading the files?**
A bundle is **one file** containing every file and every version. Uploading one file is simple, and the full history survives. Uploading thousands of small files would be slow and could leave S3 with a half-updated project.

**Why "write to `.tmp`, then rename"?**
The sync container watches `repo.bundle`. If it uploaded while the bundle was half-written, S3 would hold a broken file. Renaming is instant and all-or-nothing, so the sync container only ever sees a complete bundle.

**Why is a restore a new commit instead of deleting newer versions?**
So nothing is ever lost. The user can restore v2, then change their mind and restore v3.

**Why two volumes?**
The `sync` volume holds only the bundle, so the sync container never sees or touches project files. The `workspace` volume is private to this container, and it survives container restarts, so a restart doesn't need a fresh clone or `npm ci`.

**Why does the server exit when `next dev` dies, instead of restarting it?**
Kubernetes already restarts crashed containers, with increasing wait times (*CrashLoopBackOff*). Letting it do that is simpler, and the restarts are visible in `kubectl get pods`.

**Why is git run with `execFile` and not through a shell?**
Commit messages come from the AI or the user. Through a shell, a message like `x"; rm -rf /` could run as a command. `execFile` passes it as plain text.

**Why a JWT token, and why must it name the project?**
The `fs.` domain makes port 8357 public. The backend already knows which user owns which project, so it signs a short-lived token for one project. The pod only needs the shared secret to check it: no database call per request. Putting `projectId` in the token means a valid token for project A can't open project B. The expiry limits the damage if a token leaks.

**Why does the server refuse to start without the auth settings?**
Secure by default. If auth were silently skipped when a variable was missing, one typo in the pod spec would leave every project open. `AUTH_DISABLED=1` must be set on purpose, and it prints a warning.

**Why is `/health` open?**
Kubernetes's probes call it without a token, and it reveals nothing about the project.

**Why does `/api/cli/exec` only allow a short list of npm commands?**
The commands come from the AI. An open "run anything" endpoint would let a bad or confused request delete files, start servers that clash with `next dev`, or download code from anywhere. A fixed list, checked argument by argument and run without a shell, keeps the useful part (installing packages) and blocks the rest. New commands can be added to the list in `routes/cli.js` when needed.

**Why one git operation at a time?**
Two commits running together would fight over git's lock file. A small queue runs them in order.

---

## 11. How the other parts connect

| Part (owner) | What it needs from this container |
|---|---|
| **Sync container** (teammate) | Mount the volume named **`sync`** at **`/sync`**. Init: put this project's bundle (or the default one) at **`/sync/repo.bundle`**. Main: upload `/sync/repo.bundle` whenever it changes; ignore `*.tmp` files. |
| **Router** (teammate) | Pod and Service are named **`project-<mongoId>`**. `<id>.preview.…` goes to port **3000**, `<id>.fs.…` to port **8357**. Preview traffic needs WebSocket support (hot reload). |
| **Agent tools** (another student) | The tools only call this API: file tools use **`GET /api/fs/tree`**, **`GET /api/fs/files`**, **`PUT /api/fs/files`**, **`DELETE /api/fs/files`**; the CLI tool uses **`POST /api/cli/exec`**. All endpoints live in this mini server. |
| **Backend / AI agent** | Calls `PUT /api/fs/files` and `POST /api/cli/exec` while working, then `POST /api/git/commit` once per finished request. Uses `/api/git/history` and `/api/git/restore` for version history. |

### S3 layout (agree with the sync container)

| S3 key | What it is | Written by | Read by |
|---|---|---|---|
| `defaults/nextjs.bundle` | The **boilerplate**: starting point for every new project | `backend/scripts/create-default-bundle.js`, once (or when the starter changes) | Sync init container, for **new** projects |
| `projects/<projectId>/repo.bundle` | One project's full history | Sync main container, after every commit | Sync init container, for **existing** projects |

The sync init container decides per pod:
1. `projects/<projectId>/repo.bundle` exists → **existing project** → download it.
2. Otherwise → **new project** → download `defaults/nextjs.bundle`.
3. Either way, save it as `/sync/repo.bundle`. The mini server doesn't need to know which one it got.

**Rule:** uploads always go to `projects/<projectId>/repo.bundle`, **never** to `defaults/nextjs.bundle`. Otherwise every new project would start with someone else's code.

`pods/workspace` in this repo is only the **source** of the boilerplate bundle. Pods never use it directly; it isn't even in the Docker image.

Kubernetes **Service names must start with a letter**, and MongoDB ids start with a digit, so names are `project-<mongoId>`, not `<mongoId>-service`.

---

## 12. Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| `EADDRINUSE: address already in use :3000` | Another program (often an old `npm run dev`) uses port 3000 | `lsof -i :3000`, then `kill <PID>` of the `LISTEN` line |
| `no bundle at …/repo.bundle` | Nothing in the sync folder | Create the default bundle and copy it there (section 7) |
| `EACCES: permission denied, open '/app/server.js'` | Old image built before the permissions fix | `git pull`, then `docker build` again |
| Docker run fails with native-module errors | Reused a folder whose `node_modules` were installed on macOS/Windows | Use new, empty folders for Docker |
| First page load is slow in Docker on Mac/Windows | The first compile reads thousands of files through the shared folder | Wait (later loads are fast), or use a Docker volume: `-v kodr-ws:/workspace` |
| `503 project not ready` | Still cloning or running `npm ci` | Wait until `/health` shows `"phase":"ready"` |
| `PROJECT_ID is not set` on startup | Auth settings missing | Set `PROJECT_ID` and `PREVIEW_TOKEN_SECRET`, or `AUTH_DISABLED=1` locally |
| `401 missing token` / `invalid token` | No or wrong `Authorization` header, or expired | Create a fresh token with the same secret as the server |
| `403 token is for a different project` | Token's `projectId` doesn't match the pod's `PROJECT_ID` | Create the token for this project |
| Browser: "blocked by CORS policy" | The page's origin isn't in `ALLOWED_ORIGINS` | Add the exact origin (scheme + host + port) |
| `command not found` for a path command | Wrong folder | Run from the repo root |
| Pod shows `ErrImageNeverPull` | The cluster can't see your locally built image (Docker Desktop's "kind" Kubernetes keeps its own image store per node) | `./pods/test-k8s.sh` copies the image in automatically. By hand: `docker save kodr-preview:dev \| docker exec -i desktop-control-plane ctr -n k8s.io images import -` |

---

## 13. Status and limitations

**Tested**
- Startup from the default bundle; the preview loads.
- Commit, history and restore, including edge cases (unknown version, invalid id, unsaved edits).
- File endpoints: list, read, write and delete, including rejected paths (`../`, `.git`, `node_modules`), folders, missing files, and all-or-nothing batches.
- `/api/cli/exec`: `npm install` / `uninstall` / `ls` / `run lint`, a failing install (exit code returned), and every rejected case (other programs, `run dev`, shell characters, git/path packages, unknown flags).
- The bundle is rebuilt after every commit and restore, and a fresh clone of it has the full history.
- A new pod restoring from only the bundle, the missing-bundle error, and graceful shutdown.
- Docker image builds and runs (startup from `/sync/repo.bundle`, `/health`, `/api/git/history`).
- Auth: no token, wrong secret, expired, missing audience, broken token (all `401`), token for another project (`403`), valid token (`200`); refusing to start without settings; `AUTH_DISABLED=1` dev mode.
- CORS: allowed origin gets the headers and a `204` preflight; other origins get none and a `403` preflight.
- Default bundle upload to an S3-compatible server: upload, size check, download, and `git clone` of the downloaded bundle.
- **The pod in Kubernetes** (Docker Desktop, `./pods/test-k8s.sh`): image loaded into the cluster, bundle seeded into the `sync` volume, pod Ready, `/health`, `401` without a token, `GET /api/fs/tree` with a token, `PUT /api/fs/files` changing the live preview, `POST /api/git/commit` updating the bundle in the `sync` volume, and `GET /api/git/history`. All passed.

**Not yet tested**
- Uploading to a real AWS S3 bucket (the same code was tested against a local S3-compatible server).

**Not part of this folder**
- The sync container, the router, the agent's file-system/CLI tools (they call this API), and creating pods from the backend on request.

**Known limitations**
- Every fresh pod runs `npm ci` (20–90 s), because bundles don't contain `node_modules`. A possible later improvement is baking the template's packages into the image.
- The backend must create the tokens (snippet in the Authentication section) and share `PREVIEW_TOKEN_SECRET` with the pods.

---

## 14. What has been built (change history)

In the order it was built on the `feat/app-container` branch:

| # | Change | Why |
|---|---|---|
| 1 | **Next.js starter** in `pods/workspace` (JavaScript, App Router, Tailwind) | The boilerplate every new project starts from |
| 2 | **Mini server core**: starts `next dev` on 3000, `GET /health` on 8357 | One process that runs and supervises the preview |
| 3 | **`PUT /api/fs/files`** with path checks and all-or-nothing batches | Let the AI change code safely |
| 4 | **Crash handling**: if `next dev` dies, exit so Kubernetes restarts the container | Kubernetes already restarts crashed containers, with backoff |
| 5 | **Graceful shutdown**: SIGTERM to `next dev` up to 3 times, then SIGKILL, done within 10 s | Clean stop, leaving the sync container time for its last upload |
| 6 | **Code split** into `server.js` + `routes/` + `lib/` | One job per file, fewer merge conflicts |
| 7 | **Startup from the bundle**: clone `/sync/repo.bundle`, `npm ci`, start `next dev` | New and existing projects start the same way |
| 8 | **`POST /api/git/commit`, `GET /api/git/history`, `POST /api/git/restore`** with atomic bundle writes | Version history, and the bundle the sync container uploads |
| 9 | **Default bundle script** (`backend/scripts/create-default-bundle.js`) | Creates the starter bundle for new projects (no faculty file changed) |
| 10 | **Dockerfile** (`node:22-slim` + git + tini, non-root) and **`pod.yml`** | Package it as the app container and run it as a pod |
| 11 | **Bundle moved to its own `sync` volume** at `/sync/repo.bundle` | The sync container only sees the bundle, never the project files |
| 12 | **Dockerfile permission fix** (`chmod -R a+rX /app`) | Fixed `EACCES` when the non-root user read the code |
| 13 | **`POST /api/cli/exec`** (allow-listed npm commands, no shell) | The AI can install the packages its code needs |
| 14 | **`GET /api/fs/tree`, `GET /api/fs/files`, `DELETE /api/fs/files`** | The AI can see and read the project and remove files, not just write |
| 15 | **Token auth (JWT, per project) + CORS** on port 8357 | The `fs.` domain makes 8357 public; only the owner's backend may use it |
| 16 | **S3 upload check + `S3_ENDPOINT`** in the bundle script | Verify uploads; test with MinIO or a local S3 server |
| 17 | **`test-k8s.sh`**: one-command Kubernetes test, including loading the image into Docker Desktop's "kind" nodes | Repeatable end-to-end test of the real pod. All checks pass |
| 18 | **This README**, including Windows instructions | So anyone can understand, run and check the work |

