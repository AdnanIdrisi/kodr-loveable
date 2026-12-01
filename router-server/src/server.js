import http from "node:http";

import { env } from "./config/env.js";
import { extractProjectId } from "./utils/hostname.js";

import {
    resolveProjectTarget
} from "./services/project-resolver.js";

import { proxy } from "./proxy/reverse-proxy.js";

function getTarget(req) {
    const projectId = extractProjectId(
        req.headers.host,
        env.previewBaseDomain
    );

    return resolveProjectTarget(
        projectId,
        env.k8sNamespace,
        env.projectServicePort
    );
}

const server = http.createServer((req, res) => {

    if (req.url === "/healthz") {
        return res.writeHead(200).end("OK");
    }

    let target;

    try {
        target = getTarget(req);
    } catch (error) {
        return res.writeHead(400).end(error.message);
    }

    console.log({
        host: req.headers.host,
        target
    });

    proxy.web(req, res, {
        target
    });
});

// Handle WebSocket upgrade requests separately.
server.on("upgrade", (req, socket, head) => {

    let target;

    try {
        target = getTarget(req);
    } catch {
        socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
        return socket.destroy();
    }

    proxy.ws(req, socket, head, {
        target
    });
});

server.listen(env.port, "0.0.0.0", () => {
    console.log(`Router Server running on port ${env.port}`);
});