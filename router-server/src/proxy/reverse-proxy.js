import httpProxy from "http-proxy";

/**
 * Creates a configured http-proxy instance with HTTP and WebSocket error handling.
 */
export function createReverseProxy() {
    const proxyServer = httpProxy.createProxyServer({
        changeOrigin: true,
        xfwd: true,
        ws: true,
        proxyTimeout: 30000,
        timeout: 35000
    });

    proxyServer.on("error", (error, req, res) => {
        console.error("Proxy error:", error.message);

        if (!res || res.destroyed) {
            return;
        }

        if (typeof res.writeHead === "function") {
            if (!res.headersSent) {
                res.writeHead(502, {
                    "Content-Type": "text/plain"
                });
                res.end("Project is temporarily unavailable");
            }
            return;
        }

        // WebSocket upgrade errors pass a net.Socket instead of an HTTP ServerResponse.
        if (res.writable) {
            res.write("HTTP/1.1 502 Bad Gateway\r\n\r\nProject is temporarily unavailable");
        }
        res.destroy();
    });

    return proxyServer;
}

export const proxy = createReverseProxy();
