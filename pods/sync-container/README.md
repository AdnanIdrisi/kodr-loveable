# Sync Container (`initContainer` + S3 Sidecar)

Single-image container that:
1. **As `initContainer` (`node src/hydrate.js`):**
   - Returning project: downloads `s3://<S3_BUCKET>/projects/<PROJECT_ID>/repo.bundle` to `/sync/repo.bundle`.
   - New project: server-side copies `templates/nextjs/repo.bundle` to `projects/<PROJECT_ID>/repo.bundle` in S3, then downloads it to `/sync/repo.bundle`.
2. **As sidecar (`node src/uploader.js`):**
   - Watches `/sync/repo.bundle` (no `chokidar`, no `git`, no HTTP server) and uploads whenever `mini-http-server` updates the bundle after `/checkpoint` or `/restore`.
   - Flushes any pending upload on `SIGTERM`.

## Kubernetes Pod Integration (for teammates)

```yaml
volumes:
  - name: workspace
    emptyDir: {}
  - name: sync
    emptyDir: {}

initContainers:
  - name: hydrate
    image: sync-container:latest
    command: ["node", "src/hydrate.js"]
    volumeMounts:
      - name: sync
        mountPath: /sync
    env:
      - name: PROJECT_ID
        value: "<project-id>"
      - name: S3_BUCKET
        value: "<s3-bucket>"
      - name: AWS_REGION
        value: "<aws-region>"

containers:
  - name: project-runtime
    image: project-runtime:latest
    # No AWS credentials here; clones /sync/repo.bundle -> /workspace on boot
    # and writes updated /sync/repo.bundle on /checkpoint or /restore
    volumeMounts:
      - name: workspace
        mountPath: /workspace
      - name: sync
        mountPath: /sync

  - name: sync-container
    image: sync-container:latest
    command: ["node", "src/uploader.js"]
    volumeMounts:
      - name: sync
        mountPath: /sync
    resources:
      requests:
        cpu: "25m"
        memory: "48Mi"
      limits:
        cpu: "100m"
        memory: "128Mi"
    env:
      - name: PROJECT_ID
        value: "<project-id>"
      - name: S3_BUCKET
        value: "<s3-bucket>"
      - name: AWS_REGION
        value: "<aws-region>"
```
