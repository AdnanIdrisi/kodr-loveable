export function extractProjectId(hostHeader, baseDomain) {
    if (!hostHeader) {
        throw new Error("Missing hostname");
    }

    let hostname;

    try {
        hostname = new URL(`http://${hostHeader}`).hostname.toLowerCase();
    } catch {
        throw new Error("Invalid hostname");
    }

    const suffix = `.${baseDomain.toLowerCase()}`;

    if (!hostname.endsWith(suffix)) {
        throw new Error("Invalid preview domain");
    }

    const projectId = hostname.slice(0, -suffix.length);

    // Only one subdomain label is allowed.
    if (!/^[a-f0-9]{24}$/i.test(projectId)) {
        throw new Error("Invalid project ID");
    }

    return projectId;
}