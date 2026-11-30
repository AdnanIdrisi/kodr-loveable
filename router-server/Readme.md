# Router Server – Project Documentation

## 1. What Were We Building?

We needed to build a **Router Server** for our Lovable-like website builder.

Whenever a user opens a generated project's preview URL, the Router Server identifies which project is being requested and forwards the request to that project's Kubernetes Service.

Example preview URLs:

- `a07f1f77bcf86cd799439011.preview.example.com`
- `b08f1f77bcf86cd799439012.preview.example.com`

Both requests reach the same Router Server but are forwarded to different project services.

## 2. Expected Architecture

```text
Browser
   |
   | Project Preview URL
   |
Kubernetes Ingress
   |
Router Service
   |
Router Server
   |
Extract Project ID
   |
Resolve Project Service
   |
Kubernetes DNS
   |
Project Service
   |
Project Pod
   |
Generated Website
```

## 3. Router Server Responsibilities

1. Receive incoming HTTP requests.
2. Read the hostname from the request.
3. Extract the project ID from the preview domain.
4. Validate the project ID and preview domain.
5. Generate the corresponding Kubernetes Service DNS.
6. Forward the request to the correct Project Service.
7. Return the project's response to the browser.
8. Handle unavailable projects and upstream errors gracefully.
9. Expose a health endpoint for Kubernetes health checks.

**Important:** The Router does not create or delete projects. Project provisioning and lifecycle management belong to the main backend/system.

## 4. Implementation Completed

### A. Router Server Application

Created using Node.js.

Implemented:

- Hostname extraction and validation.
- Project ID validation.
- Kubernetes Service DNS resolution.
- HTTP reverse proxy using `http-proxy`.
- Proxy error handling.
- Health endpoint: `/healthz`.

### B. Docker Configuration

Created a Dockerfile for the Router Server.

- Node.js Alpine base image.
- Production dependency installation.
- Application source copied into the image.
- Container exposes port `8080`.

### C. Kubernetes Configuration

Created:

- `k8s/router-deployment.yml`
- `k8s/router-service.yml`

Configured:

- 2 Router Server replicas.
- Container port: `8080`.
- Service port: `80`.
- CPU and memory requests/limits.
- Readiness and liveness probes.
- Environment variables for domain, namespace and project service port.

### D. Kubernetes Service Resolution

Implemented dynamic service resolution using:

```text
<projectId>-service.<namespace>.svc.cluster.local
```

This allows the Router to find the correct project without maintaining individual Pod IP addresses.

## 5. Testing Completed

| Test | Expected Result | Status |
|---|---|---|
| Router health endpoint | HTTP 200 | Passed |
| Single project routing | Correct project response | Passed |
| Multiple project routing | Different project responses | Passed |
| Invalid project ID | HTTP 400 | Passed |
| Invalid preview domain | HTTP 400 | Passed |
| Non-existing project Service | HTTP 502 | Passed |
| Router logs | Routing and proxy errors visible | Verified |

For testing, we created two dummy Nginx deployments with different responses. Both project preview hostnames successfully reached their respective services.

We also verified that a non-existing Kubernetes Service produces a `502 Bad Gateway` response without crashing the Router.

## 6. Kubernetes Commands – How to Use and Test

Run these commands from the root project directory using PowerShell.

### A. Check Kubernetes Connection

```powershell
kubectl config current-context
kubectl cluster-info
kubectl get nodes
```

These commands verify that kubectl is connected to the local Kubernetes cluster.

### B. Build Router Docker Image

```powershell
docker build -t router-server:latest ./router-server
```

Builds the Router Server Docker image.

### C. Deploy Router Server

```powershell
kubectl apply -f k8s/router-deployment.yml
kubectl apply -f k8s/router-service.yml
```

Creates or updates the Router Deployment and Service.

### D. Check Router Pods

```powershell
kubectl get pods
kubectl get pods -l app=router-server
```

Check whether the Router Pods are running.

Expected: Two Router Pods with `Running` status.

### E. Check Router Service

```powershell
kubectl get services
kubectl describe service router-service
```

Verifies that the Router Service exists and forwards traffic to the correct target port.

### F. Check Deployment Status

```powershell
kubectl get deployments
kubectl describe deployment router-server-deployment
```

Checks replica count, rollout status and deployment configuration.

### G. Port Forwarding

```powershell
kubectl port-forward service/router-service 8080:80
```

This exposes the Kubernetes Router Service on your local machine.

Keep this terminal open while testing.

Your Router can now be accessed at:

```text
http://localhost:8080
```

### H. Test Health Endpoint

Open another PowerShell terminal:

```powershell
curl.exe -i http://localhost:8080/healthz
```

Expected:

```text
HTTP/1.1 200 OK
OK
```

### I. Create Dummy Project Deployments

Create the first dummy project:

```powershell
kubectl create deployment demo-project --image=nginx

kubectl expose deployment demo-project `
  --name=a07f1f77bcf86cd799439011-service `
  --port=80 --target-port=80
```

Create the second dummy project:

```powershell
kubectl create deployment demo-project-2 --image=nginx

kubectl expose deployment demo-project-2 `
  --name=b08f1f77bcf86cd799439012-service `
  --port=80 --target-port=80
```

These create two separate Kubernetes Deployments and Services.

### J. Set Different Responses for Each Project

```powershell
kubectl exec deployment/demo-project -- sh -c "echo 'Hello from Project 1' > /usr/share/nginx/html/index.html"

kubectl exec deployment/demo-project-2 -- sh -c "echo 'Hello from Project 2' > /usr/share/nginx/html/index.html"
```

This makes it easy to verify that the Router is reaching the correct project.

### K. Test Multiple Project Routing

Test Project 1:

```powershell
curl.exe -H "Host: a07f1f77bcf86cd799439011.preview.example.com" http://localhost:8080
```

Expected:

```text
Hello from Project 1
```

Test Project 2:

```powershell
curl.exe -H "Host: b08f1f77bcf86cd799439012.preview.example.com" http://localhost:8080
```

Expected:

```text
Hello from Project 2
```

### L. Test Invalid Project ID

```powershell
curl.exe -i -H "Host: invalid-id.preview.example.com" http://localhost:8080
```

Expected: `400 Bad Request`.

### M. Test Invalid Preview Domain

```powershell
curl.exe -i -H "Host: a07f1f77bcf86cd799439011.wrong.example.com" http://localhost:8080
```

Expected: `400 Bad Request`.

### N. Test Non-Existing Project Service

```powershell
curl.exe -i -H "Host: c09f1f77bcf86cd799439013.preview.example.com" http://localhost:8080
```

Expected: `502 Bad Gateway`.

This verifies how the Router handles a valid project ID when its Kubernetes Service does not exist.

### O. Check Router Logs

```powershell
kubectl logs deployment/router-server-deployment --tail=50
```

Follow logs continuously:

```powershell
kubectl logs -f deployment/router-server-deployment
```

If you have multiple Router replicas, Kubernetes may select only one Pod. To inspect a specific Pod:

```powershell
kubectl get pods -l app=router-server

kubectl logs <router-pod-name> --tail=50
```

### P. Inspect Kubernetes Events

```powershell
kubectl get events --sort-by=.metadata.creationTimestamp
```

Useful for debugging image pull errors, failed deployments and scheduling problems.

### Q. Restart Router Deployment

```powershell
kubectl rollout restart deployment/router-server-deployment
```

Check rollout status:

```powershell
kubectl rollout status deployment/router-server-deployment
```

### R. Delete Dummy Test Projects

After testing, remove the dummy resources:

```powershell
kubectl delete service a07f1f77bcf86cd799439011-service
kubectl delete service b08f1f77bcf86cd799439012-service

kubectl delete deployment demo-project
kubectl delete deployment demo-project-2
```

**Note:** These commands delete only the dummy test projects, not the Router Server.

## 7. Current Implementation Status

<badge color="success">Core HTTP routing implemented and tested</badge>

### Completed

- [x] Router Server application.
- [x] Hostname parsing.
- [x] Project ID validation.
- [x] Preview domain validation.
- [x] Kubernetes Service DNS resolution.
- [x] HTTP reverse proxy.
- [x] Proxy error handling.
- [x] Health endpoint.
- [x] Docker image.
- [x] Kubernetes Deployment.
- [x] Kubernetes Service.
- [x] Multiple project routing tests.
- [x] Invalid hostname tests.
- [x] Missing Service tests.
- [x] Basic log verification.

### Remaining

- [ ] Connect Router Service with Kubernetes Ingress.
- [ ] Configure wildcard preview domain routing.
- [ ] Test the complete browser-to-project request flow.
- [ ] Review production error handling, timeouts and logging.
- [ ] Perform additional reliability and load testing.

**WebSocket support:** The initial implementation includes WebSocket upgrade handling, but it is not currently required for our project, so we have not prioritized testing it.

## 8. Current Overall Progress

Approximately **75–80% complete** (rough estimate).

The core Router Server functionality is implemented and tested locally on Docker Desktop Kubernetes.

The major remaining task is integrating it with Kubernetes Ingress and verifying the complete preview-domain flow.

## 9. Final Goal

When a user creates a project, the system provisions its project-specific Kubernetes Service and Pod.

When the user opens the preview URL:

1. The request reaches Kubernetes Ingress.
2. Ingress forwards it to the Router Service.
3. Router Server extracts the project ID.
4. Router resolves the corresponding Kubernetes Service.
5. The request reaches the correct Project Pod.
6. The generated website is returned to the browser.

**The main objective is to use one Router Server to route requests dynamically to multiple generated projects without needing a separate Router for every project.**