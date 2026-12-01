import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
    path: fileURLToPath(new URL("../../.env", import.meta.url)),
    quiet: true
});

const VALID_NODE_ENVS = ["development", "test", "production"];
const DNS_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

function parsePort(rawValue, defaultValue, name) {
    const port = Number(rawValue?.trim() || defaultValue);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`Invalid ${name}: must be an integer between 1 and 65535`);
    }
    return port;
}

const nodeEnv = process.env.NODE_ENV?.trim() || "development";
if (!VALID_NODE_ENVS.includes(nodeEnv)) {
    throw new Error("NODE_ENV must be development, test, or production");
}

const previewBaseDomain = process.env.PREVIEW_BASE_DOMAIN?.trim().toLowerCase();
if (!previewBaseDomain) {
    throw new Error("Missing environment variable: PREVIEW_BASE_DOMAIN");
}
if (previewBaseDomain.length > 253 || !DOMAIN_RE.test(previewBaseDomain)) {
    throw new Error("Invalid PREVIEW_BASE_DOMAIN: must be a valid hostname without protocol or port");
}

const k8sNamespace = (process.env.K8S_NAMESPACE?.trim() || "default").toLowerCase();
if (!DNS_LABEL_RE.test(k8sNamespace)) {
    throw new Error("Invalid K8S_NAMESPACE: must be a valid Kubernetes DNS label");
}

const port = parsePort(process.env.PORT, 8080, "PORT");
const projectServicePort = parsePort(process.env.PROJECT_SERVICE_PORT, 80, "PROJECT_SERVICE_PORT");

export const env = Object.freeze({
    nodeEnv,
    port,
    previewBaseDomain,
    k8sNamespace,
    projectServicePort
});
