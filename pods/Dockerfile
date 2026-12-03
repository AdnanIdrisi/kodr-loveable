# App container: mini HTTP server (:8357) + next dev (:3000)
# Build from the repo root:  docker build -t kodr-preview:dev ./pods
#
# The user's project is NOT baked in. At runtime the sync init container puts repo.bundle in
# the shared "sync" volume (/sync), and the mini server clones it into /workspace/project.

# glibc base (not alpine): Next.js/Turbopack and Tailwind ship native binaries for it
FROM node:22-slim

# git  → clone / commit / bundle the user's project
# tini → tiny init as PID 1: forwards SIGTERM to node and reaps zombie child processes
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates tini \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install the mini server's dependencies first (cached layer while only code changes)
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY server/ ./

# Make the code readable by the non-root user, whatever permissions the files had on the host
RUN chmod -R a+rX /app

# Volume mount points, owned by the non-root "node" user (UID 1000)
RUN mkdir -p /workspace /sync && chown node:node /workspace /sync

ENV WORKSPACE=/workspace \
    SYNC_DIR=/sync \
    NEXT_TELEMETRY_DISABLED=1

USER node
EXPOSE 3000 8357

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "/app/server.js"]
