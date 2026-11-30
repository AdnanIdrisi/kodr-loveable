export function resolveProjectTarget(projectId, namespace, port) {

    const serviceName = `${projectId}-service`;

    const serviceDNS =
        `${serviceName}.${namespace}.svc.cluster.local`;

    return `http://${serviceDNS}:${port}`;
}