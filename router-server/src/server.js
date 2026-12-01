import http from "node:http";
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { parseProjectHost } from "./utils/hostname.js";
import { resolveRouteTarget } from "./services/project-resolver.js";
import { createReverseProxy } from "./proxy/reverse-proxy.js";

/**
 * Creates the HTTP and WebSocket router server for preview and file-system domains.
 */
export function createRouterServer({
    config,
    proxy = createReverseProxy(),
    resolveTarget = resolveRouteTarget
}) {
    function getTarget(req) {
        const route = parseProjectHost(req.headers.host, {
            preview: config.previewBaseDomain,
            fs: config.fsBaseDomain
        });

        return {
            ...route,
            target: resolveTarget(route, config)
        };
    }

    const server = http.createServer((req, res) => {
        if (req.url === "/healthz") {
            return res.writeHead(200).end("OK");
        }

        let resolved;

        try {
            resolved = getTarget(req);
        } catch (error) {
            return res.writeHead(400).end(error.message);
        }

        console.log({
            host: req.headers.host,
            domainType: resolved.domainType,
            projectId: resolved.projectId,
            target: resolved.target
        });

        proxy.web(req, res, {
            target: resolved.target
        });
    });

    // Handle WebSocket upgrade requests separately.
    server.on("upgrade", (req, socket, head) => {
        let resolved;

        try {
            resolved = getTarget(req);
        } catch {
            socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
            return socket.destroy();
        }

        console.log({
            event: "ws_upgrade",
            host: req.headers.host,
            domainType: resolved.domainType,
            projectId: resolved.projectId,
            target: resolved.target
        });

        proxy.ws(req, socket, head, {
            target: resolved.target
        });
    });

    server.on("close", () => {
        proxy.options?.agent?.destroy?.();
    });

    return server;
}

const isMainModule = Boolean(
    process.argv[1] &&
    pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url
);

if (isMainModule) {
    const { env } = await import("./config/env.js");
    const server = createRouterServer({ config: env });

    server.listen(env.port, "0.0.0.0", () => {
        console.log(`Router Server running on port ${env.port}`);
    });
}
