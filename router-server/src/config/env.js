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

function parseDomain(rawValue, defaultValue, name) {
    const domain = (rawValue?.trim() || defaultValue || "").toLowerCase();
    if (!domain) {
        throw new Error(`Missing environment variable: ${name}`);
    }
    if (domain.length > 253 || !DOMAIN_RE.test(domain)) {
        throw new Error(`Invalid ${name}: must be a valid hostname without protocol or port`);
    }
    return domain;
}

const nodeEnv = process.env.NODE_ENV?.trim() || "development";
if (!VALID_NODE_ENVS.includes(nodeEnv)) {
    throw new Error("NODE_ENV must be development, test, or production");
}

const previewBaseDomain = parseDomain(process.env.PREVIEW_BASE_DOMAIN, undefined, "PREVIEW_BASE_DOMAIN");
const fsBaseDomain = parseDomain(process.env.FS_BASE_DOMAIN, "fs.example.com", "FS_BASE_DOMAIN");
if (previewBaseDomain === fsBaseDomain) {
    throw new Error("PREVIEW_BASE_DOMAIN and FS_BASE_DOMAIN must be different");
}

const k8sNamespace = (process.env.K8S_NAMESPACE?.trim() || "default").toLowerCase();
if (!DNS_LABEL_RE.test(k8sNamespace)) {
    throw new Error("Invalid K8S_NAMESPACE: must be a valid Kubernetes DNS label");
}

const port = parsePort(process.env.PORT, 8080, "PORT");
const projectServicePort = parsePort(process.env.PROJECT_SERVICE_PORT, 80, "PROJECT_SERVICE_PORT");
const fsServicePort = parsePort(process.env.FS_SERVICE_PORT, 8357, "FS_SERVICE_PORT");

export const env = Object.freeze({
    nodeEnv,
    port,
    previewBaseDomain,
    fsBaseDomain,
    k8sNamespace,
    projectServicePort,
    fsServicePort
});
