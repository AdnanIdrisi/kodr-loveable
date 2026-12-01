import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import http from "node:http";
import net from "node:net";

import { createRouterServer } from "../src/server.js";
import { resolveRouteTarget } from "../src/services/project-resolver.js";

const WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function encodeTextFrame(text, { masked = false } = {}) {
    const payload = Buffer.from(text, "utf8");
    assert.ok(payload.length < 126, "Test helper expects payload < 126 bytes");

    if (!masked) {
        return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
    }

    const maskKey = randomBytes(4);
    const maskedPayload = Buffer.allocUnsafe(payload.length);
    for (let i = 0; i < payload.length; i += 1) {
        maskedPayload[i] = payload[i] ^ maskKey[i % 4];
    }

    return Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), maskKey, maskedPayload]);
}

function decodeTextFrame(buffer) {
    if (buffer.length < 2) return null;
    const isMasked = (buffer[1] & 0x80) !== 0;
    const length = buffer[1] & 0x7f;
    const offset = 2 + (isMasked ? 4 : 0);
    if (buffer.length < offset + length) return null;

    const payload = Buffer.allocUnsafe(length);
    if (isMasked) {
        const maskKey = buffer.subarray(2, 6);
        for (let i = 0; i < length; i += 1) {
            payload[i] = buffer[offset + i] ^ maskKey[i % 4];
        }
    } else {
        buffer.copy(payload, 0, offset, offset + length);
    }

    return {
        text: payload.toString("utf8"),
        bytesRead: offset + length
    };
}

function attachWebSocketEcho(httpServer, upstreamLabel) {
    httpServer.on("upgrade", (req, socket) => {
        const key = req.headers["sec-websocket-key"];
        const accept = createHash("sha1").update(`${key}${WS_MAGIC}`).digest("base64");

        socket.write(
            "HTTP/1.1 101 Switching Protocols\r\n" +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
        );

        let buffer = Buffer.alloc(0);
        socket.on("data", (chunk) => {
            buffer = Buffer.concat([buffer, chunk]);
            const frame = decodeTextFrame(buffer);
            if (!frame) return;
            buffer = buffer.subarray(frame.bytesRead);

            const reply = JSON.stringify({
                upstream: upstreamLabel,
                url: req.url,
                forwardedProto: req.headers["x-forwarded-proto"],
                echo: frame.text
            });
            socket.write(encodeTextFrame(reply));
            socket.end();
        });
    });
}

function wsRoundTrip({ port, host, path = "/", message }) {
    return new Promise((resolve, reject) => {
        const key = randomBytes(16).toString("base64");
        const socket = net.connect(port, "127.0.0.1", () => {
            socket.write(
                `GET ${path} HTTP/1.1\r\n` +
                `Host: ${host}\r\n` +
                `Upgrade: websocket\r\n` +
                `Connection: Upgrade\r\n` +
                `Sec-WebSocket-Key: ${key}\r\n` +
                `Sec-WebSocket-Version: 13\r\n\r\n`
            );
        });

        let buffer = Buffer.alloc(0);
        let upgraded = false;

        socket.on("data", (chunk) => {
            buffer = Buffer.concat([buffer, chunk]);

            if (!upgraded) {
                const headerEnd = buffer.indexOf("\r\n\r\n");
                if (headerEnd === -1) return;

                const headerText = buffer.subarray(0, headerEnd).toString("utf8");
                if (!headerText.startsWith("HTTP/1.1 101")) {
                    socket.destroy();
                    return resolve({ statusLine: headerText.split("\r\n")[0], payload: null });
                }

                upgraded = true;
                buffer = buffer.subarray(headerEnd + 4);
                socket.write(encodeTextFrame(message, { masked: true }));
            }

            if (upgraded && buffer.length > 0) {
                const frame = decodeTextFrame(buffer);
                if (frame) {
                    socket.destroy();
                    resolve({ statusLine: "HTTP/1.1 101 Switching Protocols", payload: JSON.parse(frame.text) });
                }
            }
        });

        socket.on("error", reject);
    });
}

const PROJECT_ID = "a07f1f77bcf86cd799439011";
const SECOND_PROJECT_ID = "c09f1f77bcf86cd799439013";
const MISSING_PROJECT_ID = "b08f1f77bcf86cd799439012";

const CONFIG = {
    previewBaseDomain: "preview.example.com",
    fsBaseDomain: "fs.example.com",
    k8sNamespace: "default",
    projectServicePort: 80,
    fsServicePort: 8357
};

function startMockServer(handler) {
    return new Promise((resolve) => {
        const server = http.createServer(handler);
        server.listen(0, "127.0.0.1", () => {
            resolve({ server, port: server.address().port });
        });
    });
}

function closeServer(server) {
    return new Promise((resolve) => server.close(() => resolve()));
}

function getUnusedPort() {
    return new Promise((resolve) => {
        const srv = net.createServer();
        srv.listen(0, "127.0.0.1", () => {
            const { port } = srv.address();
            srv.close(() => resolve(port));
        });
    });
}

function httpRequest({ port, host, path = "/", method = "GET", headers = {}, body = null }) {
    return new Promise((resolve, reject) => {
        const req = http.request(
            {
                hostname: "127.0.0.1",
                port,
                path,
                method,
                headers: {
                    ...(host ? { Host: host } : {}),
                    ...headers
                }
            },
            (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(chunks).toString("utf8")
                    });
                });
            }
        );
        req.on("error", reject);
        if (body) req.write(body);
        req.end();
    });
}

async function createProjectUpstreams(projectTag) {
    const nextjs = await startMockServer((req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({
            project: projectTag,
            upstream: "nextjs",
            url: req.url,
            method: req.method,
            connectionHeader: req.headers.connection,
            remotePort: req.socket.remotePort,
            forwardedHost: req.headers["x-forwarded-host"],
            customHeader: req.headers["x-test-header"]
        }));
    });
    attachWebSocketEcho(nextjs.server, `${projectTag}:nextjs`);

    const fs = await startMockServer((req, res) => {
        const chunks = [];
        req.on("data", (chunk) => chunks.push(chunk));
        req.on("end", () => {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({
                project: projectTag,
                upstream: "mini-http-fs",
                url: req.url,
                method: req.method,
                body: Buffer.concat(chunks).toString("utf8"),
                forwardedHost: req.headers["x-forwarded-host"],
                customHeader: req.headers["x-test-header"]
            }));
        });
    });
    attachWebSocketEcho(fs.server, `${projectTag}:mini-http-fs`);

    return { nextjs, fs };
}

describe("router-server HTTP & WebSocket integration", () => {
    let upstreamsByProject;
    let closedPort;
    let routerServer;
    let routerPort;
    const resolvedK8sTargets = [];

    before(async () => {
        const [projectA, projectB] = await Promise.all([
            createProjectUpstreams("project-a"),
            createProjectUpstreams("project-b")
        ]);
        upstreamsByProject = {
            [PROJECT_ID]: projectA,
            [SECOND_PROJECT_ID]: projectB
        };

        closedPort = await getUnusedPort();

        routerServer = createRouterServer({
            config: CONFIG,
            resolveTarget: (route, cfg) => {
                const k8sTarget = resolveRouteTarget(route, cfg);
                resolvedK8sTargets.push(k8sTarget);

                const projectUpstreams = upstreamsByProject[route.projectId];
                if (!projectUpstreams) {
                    return `http://127.0.0.1:${closedPort}`;
                }

                const localPort = route.domainType === "fs"
                    ? projectUpstreams.fs.port
                    : projectUpstreams.nextjs.port;
                return `http://127.0.0.1:${localPort}`;
            }
        });

        await new Promise((resolve) => {
            routerServer.listen(0, "127.0.0.1", () => {
                routerPort = routerServer.address().port;
                resolve();
            });
        });
    });

    after(async () => {
        await closeServer(routerServer);
        await Promise.all(
            Object.values(upstreamsByProject).flatMap(({ nextjs, fs }) => [
                closeServer(nextjs.server),
                closeServer(fs.server)
            ])
        );
    });

    it("responds 200 OK on /healthz", async () => {
        const res = await httpRequest({ port: routerPort, path: "/healthz" });
        assert.equal(res.status, 200);
        assert.equal(res.body, "OK");
    });

    it("routes preview domain requests to Next.js mock server and preserves path, query, and headers", async () => {
        const res = await httpRequest({
            port: routerPort,
            host: `${PROJECT_ID}.preview.example.com`,
            path: "/app/page?view=preview&id=42",
            headers: { "x-test-header": "preview-check" }
        });

        assert.equal(res.status, 200);
        const payload = JSON.parse(res.body);
        assert.equal(payload.upstream, "nextjs");
        assert.equal(payload.url, "/app/page?view=preview&id=42");
        assert.equal(payload.forwardedHost, `${PROJECT_ID}.preview.example.com`);
        assert.equal(payload.customHeader, "preview-check");
        assert.equal(
            resolvedK8sTargets.at(-1),
            `http://${PROJECT_ID}-service.default.svc.cluster.local:80`
        );
    });

    it("routes fs domain requests to Mini HTTP mock server via service port 8357 and preserves path, query, method, and body", async () => {
        const res = await httpRequest({
            port: routerPort,
            host: `${PROJECT_ID}.fs.example.com`,
            method: "POST",
            path: "/files/write?path=src/App.jsx&overwrite=true",
            headers: { "x-test-header": "fs-check", "Content-Type": "text/plain" },
            body: "export default function App() {}"
        });

        assert.equal(res.status, 200);
        const payload = JSON.parse(res.body);
        assert.equal(payload.upstream, "mini-http-fs");
        assert.equal(payload.method, "POST");
        assert.equal(payload.url, "/files/write?path=src/App.jsx&overwrite=true");
        assert.equal(payload.body, "export default function App() {}");
        assert.equal(payload.forwardedHost, `${PROJECT_ID}.fs.example.com`);
        assert.equal(payload.customHeader, "fs-check");
        assert.equal(
            resolvedK8sTargets.at(-1),
            `http://${PROJECT_ID}-service.default.svc.cluster.local:8357`
        );
    });

    it("returns 400 for invalid project IDs", async () => {
        for (const host of [
            "invalid-id.preview.example.com",
            "invalid-id.fs.example.com"
        ]) {
            const res = await httpRequest({ port: routerPort, host, path: "/" });
            assert.equal(res.status, 400);
            assert.match(res.body, /Invalid project ID/);
        }
    });

    it("returns 400 for unsupported domains", async () => {
        const res = await httpRequest({
            port: routerPort,
            host: `${PROJECT_ID}.unknown.example.com`,
            path: "/"
        });
        assert.equal(res.status, 400);
        assert.match(res.body, /Unsupported domain/);
    });

    it("returns 502 Bad Gateway when project service is unavailable", async () => {
        const res = await httpRequest({
            port: routerPort,
            host: `${MISSING_PROJECT_ID}.fs.example.com`,
            path: "/files"
        });
        assert.equal(res.status, 502);
        assert.equal(res.body, "Project is temporarily unavailable");
    });

    it("handles WebSocket upgrade errors without crashing when error handler receives a socket", async () => {
        const rawResponse = await new Promise((resolve, reject) => {
            const socket = net.connect(routerPort, "127.0.0.1", () => {
                socket.write(
                    `GET /ws HTTP/1.1\r\n` +
                    `Host: ${MISSING_PROJECT_ID}.preview.example.com\r\n` +
                    `Upgrade: websocket\r\n` +
                    `Connection: Upgrade\r\n` +
                    `Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n` +
                    `Sec-WebSocket-Version: 13\r\n\r\n`
                );
            });

            const chunks = [];
            socket.on("data", (chunk) => chunks.push(chunk));
            socket.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
            socket.on("close", () => resolve(Buffer.concat(chunks).toString("utf8")));
            socket.on("error", reject);
        });

        assert.match(rawResponse, /^HTTP\/1\.1 502 Bad Gateway/);

        // Confirm router server stays alive after the WebSocket proxy error.
        const health = await httpRequest({ port: routerPort, path: "/healthz" });
        assert.equal(health.status, 200);
    });

    it("proxies WebSocket connections on preview domain to Next.js mock server", async () => {
        const result = await wsRoundTrip({
            port: routerPort,
            host: `${PROJECT_ID}.preview.example.com`,
            path: "/_next/webpack-hmr?page=/",
            message: "ping-preview-ws"
        });

        assert.equal(result.statusLine, "HTTP/1.1 101 Switching Protocols");
        assert.deepEqual(result.payload, {
            upstream: "project-a:nextjs",
            url: "/_next/webpack-hmr?page=/",
            forwardedProto: "ws",
            echo: "ping-preview-ws"
        });
    });

    it("proxies WebSocket connections on fs domain to Mini HTTP mock server", async () => {
        const result = await wsRoundTrip({
            port: routerPort,
            host: `${PROJECT_ID}.fs.example.com`,
            path: "/watch?dir=src",
            message: "ping-fs-ws"
        });

        assert.equal(result.statusLine, "HTTP/1.1 101 Switching Protocols");
        assert.deepEqual(result.payload, {
            upstream: "project-a:mini-http-fs",
            url: "/watch?dir=src",
            forwardedProto: "ws",
            echo: "ping-fs-ws"
        });
    });

    it("routes multiple projects independently for preview, fs, and WebSocket requests", async () => {
        const [aPreview, bPreview, aFs, bFs, aWs, bWs] = await Promise.all([
            httpRequest({
                port: routerPort,
                host: `${PROJECT_ID}.preview.example.com`,
                path: "/p1"
            }),
            httpRequest({
                port: routerPort,
                host: `${SECOND_PROJECT_ID}.preview.example.com`,
                path: "/p2"
            }),
            httpRequest({
                port: routerPort,
                host: `${PROJECT_ID}.fs.example.com`,
                path: "/fs1"
            }),
            httpRequest({
                port: routerPort,
                host: `${SECOND_PROJECT_ID}.fs.example.com`,
                path: "/fs2"
            }),
            wsRoundTrip({
                port: routerPort,
                host: `${PROJECT_ID}.fs.example.com`,
                path: "/ws1",
                message: "hello-a"
            }),
            wsRoundTrip({
                port: routerPort,
                host: `${SECOND_PROJECT_ID}.fs.example.com`,
                path: "/ws2",
                message: "hello-b"
            })
        ]);

        assert.equal(JSON.parse(aPreview.body).project, "project-a");
        assert.equal(JSON.parse(aPreview.body).upstream, "nextjs");
        assert.equal(JSON.parse(bPreview.body).project, "project-b");
        assert.equal(JSON.parse(bPreview.body).upstream, "nextjs");

        assert.equal(JSON.parse(aFs.body).project, "project-a");
        assert.equal(JSON.parse(aFs.body).upstream, "mini-http-fs");
        assert.equal(JSON.parse(bFs.body).project, "project-b");
        assert.equal(JSON.parse(bFs.body).upstream, "mini-http-fs");

        assert.equal(aWs.payload.upstream, "project-a:mini-http-fs");
        assert.equal(aWs.payload.echo, "hello-a");
        assert.equal(bWs.payload.upstream, "project-b:mini-http-fs");
        assert.equal(bWs.payload.echo, "hello-b");

        assert.ok(resolvedK8sTargets.includes(`http://${PROJECT_ID}-service.default.svc.cluster.local:80`));
        assert.ok(resolvedK8sTargets.includes(`http://${SECOND_PROJECT_ID}-service.default.svc.cluster.local:80`));
        assert.ok(resolvedK8sTargets.includes(`http://${PROJECT_ID}-service.default.svc.cluster.local:8357`));
        assert.ok(resolvedK8sTargets.includes(`http://${SECOND_PROJECT_ID}-service.default.svc.cluster.local:8357`));
    });

    it("rejects WebSocket upgrades for invalid domains with 400 Bad Request", async () => {
        const result = await wsRoundTrip({
            port: routerPort,
            host: `${PROJECT_ID}.unknown.example.com`,
            path: "/ws",
            message: "should-fail"
        });

        assert.equal(result.statusLine, "HTTP/1.1 400 Bad Request");
        assert.equal(result.payload, null);
    });

    it("reuses pooled keep-alive upstream TCP connections across sequential requests", async () => {
        const first = await httpRequest({
            port: routerPort,
            host: `${PROJECT_ID}.preview.example.com`,
            path: "/asset-1.js"
        });
        const second = await httpRequest({
            port: routerPort,
            host: `${PROJECT_ID}.preview.example.com`,
            path: "/asset-2.js"
        });

        const firstBody = JSON.parse(first.body);
        const secondBody = JSON.parse(second.body);
        assert.equal(firstBody.connectionHeader, "keep-alive");
        assert.equal(secondBody.connectionHeader, "keep-alive");
        assert.equal(firstBody.remotePort, secondBody.remotePort);
    });
});
