import http from "node:http";
import dotenv from "dotenv";

import { extractProjectId } from "./utils/hostname.js";

import {
    resolveProjectTarget
} from "./services/project-resolver.js";

import { proxy } from "./proxy/reverse-proxy.js";

dotenv.config();

const PORT = Number(process.env.PORT || 8080);

const BASE_DOMAIN = process.env.PREVIEW_BASE_DOMAIN;

const NAMESPACE = process.env.K8S_NAMESPACE || "default";

const PROJECT_PORT = Number(
    process.env.PROJECT_SERVICE_PORT || 80
);

function getTarget(req) {
    const projectId = extractProjectId(
        req.headers.host,
        BASE_DOMAIN
    );

    return resolveProjectTarget(
        projectId,
        NAMESPACE,
        PROJECT_PORT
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

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Router Server running on port ${PORT}`);
});