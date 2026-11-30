import httpProxy from "http-proxy";

export const proxy = httpProxy.createProxyServer({
    changeOrigin: true,
    xfwd: true,
    ws: true,
    proxyTimeout: 30000,
    timeout: 35000
});

proxy.on("error", (error, req, res) => {
    console.error("Proxy error:", error.message);

    if (res && !res.headersSent && !res.destroyed) {
        res.writeHead(502, {
            "Content-Type": "text/plain"
        });

        res.end("Project is temporarily unavailable");
    }
});