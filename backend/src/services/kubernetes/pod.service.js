import k8s from '@kubernetes/client-node';

const kc = new k8s.KubeConfig();
kc.loadFromDefault();
const k8sApi = kc.makeApiClient(k8s.CoreV1Api);


async function createPod(projectId) {

    const podManifest = {
        metadata: {
            name: `pod-${projectId}`,
            labels: {
                projectId: projectId
            }
        },
        spec: {
            volumes: [
                {
                    name: 'sync-volume',
                    emptyDir: {}
                }
            ],
            initContainers: [
                {
                    name: `init-container-${projectId}`,
                    image: "sync:latest",
                    imagePullPolicy: 'Always',
                    command: [ "npm", "run", "hydrate" ],
                    volumeMounts: [
                        {
                            name: 'sync-volume',
                            mountPath: '/sync'
                        }
                    ],
                    restartPolicy: 'Never',
                    resources: {
                        limits: {
                            cpu: '100m',
                            memory: '128Mi'
                        },
                        requests: {
                            cpu: '100m',
                            memory: '128Mi'
                        }
                    },
                    envFrom: [
                        {
                            secretRef: {
                                name: 'sync-container-secret'
                            }
                        }
                    ],
                    env: [
                        {
                            name: 'PROJECT_ID',
                            value: projectId
                        }
                    ]
                }

            ],
            containers: [
                {
                    name: `workshop-container-${projectId}`,
                    image: "workshop:latest",
                    imagePullPolicy: 'Always',
                    restartPolicy: 'Always',
                    command: [ "node", "/app/server.js", ],
                    volumeMounts: [
                        {
                            name: 'sync-volume',
                            mountPath: '/sync'
                        }
                    ],
                    env: [
                        {
                            name: 'PROJECT_ID',
                            value: projectId
                        },
                        {
                            name: "ALLOWED_ORIGINS",
                            value: process.env.ALLOWED_ORIGINS || ""
                        }
                    ],
                    resources: {
                        limits: {
                            cpu: '250m',
                            memory: '512Mi'
                        },
                        requests: {
                            cpu: '250m',
                            memory: '512Mi'
                        }
                    }
                },
                {
                    name: `init-container-${projectId}`,
                    image: "sync:latest",
                    imagePullPolicy: 'Always',
                    command: [ "node", "/app/uploader.js" ],
                    volumeMounts: [
                        {
                            name: 'sync-volume',
                            mountPath: '/sync'
                        }
                    ],
                    restartPolicy: 'Always',
                    resources: {
                        limits: {
                            cpu: '100m',
                            memory: '128Mi'
                        },
                        requests: {
                            cpu: '100m',
                            memory: '128Mi'
                        }
                    },
                    envFrom: [
                        {
                            secretRef: {
                                name: 'sync-container-secret'
                            }
                        }
                    ],
                    env: [
                        {
                            name: 'PROJECT_ID',
                            value: projectId
                        }
                    ]
                }
            ]
        }
    }

    const serviceManifest = {
        apiVersion: 'v1',
        kind: 'Service',
        metadata: {
            name: `workshop-service-${projectId}`
        },
        spec: {
            selector: {
                projectId: projectId
            },
            ports: [
                {
                    protocol: 'TCP',
                    port: 80,
                    targetPort: 3000
                },
                {
                    protocol: 'TCP',
                    port: 8357,
                    targetPort: 8357
                }
            ]
        }
    }

}