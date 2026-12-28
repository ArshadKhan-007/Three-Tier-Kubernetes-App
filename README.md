# Three-tier Task Manager | CI/CD and GitOps

React · FastAPI · MySQL · Docker · GitHub Actions · Kubernetes · AWS EKS · Argo CD

[![PR CI](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/workflows/pr-ci.yml/badge.svg)](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/workflows/pr-ci.yml) [![Main CI](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/workflows/main-ci.yml/badge.svg?branch=main)](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/workflows/main-ci.yml) [![Docker Hub](https://img.shields.io/badge/Docker%20Hub-Images-2496ED?logo=docker&logoColor=white)](https://hub.docker.com/r/arshadkhan007/3-tier-application)

I built this three-tier task manager to learn how an application goes from source code to a running Kubernetes deployment. The app itself is simple: you can add, view and delete tasks. My main focus was building the CI pipeline, scanning the Docker images, and deploying them using GitOps.

I tested the deployment on both a local kind cluster and Amazon EKS.

- **This repo:** application code, tests, Dockerfiles and GitHub Actions workflows.
- **[CD repo](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-):** Kubernetes manifests and Argo CD configuration.
- **[Successful CI run](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/runs/52065870847)**

## How everything connects

```mermaid
flowchart TD
    Dev[Developer] --> PR[Pull request]
    PR --> Checks[PR CI: tests and security scans]
    Checks --> Main[Merge to main]
    Main --> CI[Main CI: tests, scans and quality gate]
    CI --> Build[Build and scan Docker images]
    Build --> Hub[(Docker Hub)]
    Hub -->|After both images are pushed| YQ[yq updates image tags]
    YQ --> CD[Separate CD repo]
    CD --> Kind[Argo CD on kind]
    CD --> EKS[Argo CD on EKS]
    Hub -.-> Kind
    Hub -.-> EKS
```

The CI pipeline doesn't connect directly to Kubernetes. It pushes the images to Docker Hub and updates the image tags in the CD repo. Argo CD watches that repo and applies the changes to the cluster.

## Tech stack

| Part | Tools |
| --- | --- |
| Frontend | React, Vite, Axios, Nginx |
| Backend | FastAPI, SQLAlchemy, PyMySQL, Uvicorn |
| Database | MySQL 8 |
| Containers | Docker, Docker Compose, non-root application images |
| Testing | pytest, coverage.py, Flake8, Vitest, ESLint |
| CI and security | GitHub Actions, Gitleaks, SonarCloud, Trivy |
| GitOps | yq, Helm, Kustomize, Argo CD |
| Kubernetes on AWS | EKS, managed EC2 node group, EBS CSI, gp3, Pod Identity |
| Local monitoring | Prometheus, Grafana, Loki, Promtail, Discord alerts |

## CI pipeline

I kept the pull request and main branch workflows separate. The PR workflow checks the code before I merge it. Main CI runs the checks again, builds and scans the images, and only publishes them if everything passes.

```mermaid
flowchart TD
    Start[Push to main] --> G[Gitleaks]
    G --> BE[Backend lint, pytest and coverage]
    G --> FE[Frontend lint, Vitest and build]
    G --> FS[Trivy filesystem scan]
    BE --> SQ[SonarCloud Quality Gate]
    FE --> SQ
    FS --> Gate{Checks passed?}
    SQ --> Gate
    Gate -->|Yes| FB[Build and scan frontend image]
    Gate -->|Yes| BB[Build and scan backend image]
    Gate -->|No| Stop[Stop release]
    FB --> ScanGate{Both images passed?}
    BB --> ScanGate
    ScanGate -->|No| Stop
    ScanGate -->|Yes| Push[Push both scanned images]
    Push --> YQ[Update image tags in CD repo with yq]
```

| Step | Pull request | Main |
| --- | :---: | :---: |
| Gitleaks | Yes | Yes |
| Backend and frontend tests, lint and coverage | Yes | Yes |
| Trivy filesystem scan | Yes | Yes |
| SonarCloud Quality Gate | No | Yes |
| Build and Trivy scan both images | Yes | Yes |
| Push images to Docker Hub | No | Yes |
| Update deployment image tags | No | Yes |

- [PR CI](.github/workflows/pr-ci.yml)
- [Main CI](.github/workflows/main-ci.yml)

Trivy blocks fixable HIGH and CRITICAL vulnerabilities as configured in the workflow. The images that pass the scan are saved as artifacts and then pushed to Docker Hub; they aren't rebuilt for publishing.

Both frontend and backend images use the source commit SHA as their tag, rather than just `latest`. This makes it easier to track which version is running and roll back if needed. Both image references are updated together; older releases are skipped if a newer application or CI change has landed.

README-only changes and monitoring screenshots don't trigger either workflow.

### How yq updates the CD repo

Once the two images have been pushed successfully, the pipeline checks out the CD repo, uses yq to update only the frontend and backend image fields, and pushes those changes in a single commit.

```yaml
containers:
  - name: frontend
    image: arshadkhan007/3-tier-application:frontend-<commit-sha>
```

See [this image update commit](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-/commit/d573e9c9150cb17b6928aad2677db10800073abb).

### GitHub Actions secrets

These are configured under Settings → Secrets and variables → Actions.

| Secret | Purpose |
| --- | --- |
| SONAR_TOKEN | Run SonarCloud analysis |
| SONAR_HOST_URL | SonarCloud URL |
| DOCKERHUB_TOKEN | Push images to Docker Hub |
| GITOPS_TOKEN | Update the separate CD repo |

The GitOps token only needs Contents read/write access to the CD repo. The default workflow token is read-only. I used [sonar-project.properties](sonar-project.properties) to configure SonarCloud; automatic analysis should be disabled when using CI-based analysis. Don't commit real credentials.

## Application architecture

```mermaid
flowchart LR
    Browser[Browser] --> UI[React + Nginx]
    UI -->|/api/v1| API[FastAPI :8000]
    API -->|SQLAlchemy / PyMySQL| DB[(MySQL :3306)]
    DB --- Disk[(Persistent storage)]
```

Nginx serves the React app and forwards API requests to the backend. FastAPI handles the requests and stores tasks in MySQL. The backend creates its tasks table on startup.

| API | What it does |
| --- | --- |
| GET /health | Check that the API process is running |
| GET /api/v1/items | List tasks |
| POST /api/v1/items | Create a task |
| DELETE /api/v1/items/{id} | Delete a task |

The health route checks the API process, not the database. Login and user permissions are not part of this version of the application.

## Deployment on kind and Amazon EKS

The same Docker images and application manifests are used in both environments. The differences are in storage and the Argo CD configuration.

| | Local kind | AWS EKS |
| --- | --- | --- |
| Argo CD source | K8s directory | Root Kustomize config |
| MySQL storage | Local standard StorageClass / hostPath | Encrypted gp3 EBS via EBS CSI |
| App access | NodePort or port-forward | Port-forward |

### Verified Amazon EKS deployment

On December 28, 2026, I deployed this app on Amazon EKS in N. Virginia (us-east-1), running Kubernetes 1.37. I used one managed t3.large EC2 worker node, installed Argo CD using Helm, and configured EBS CSI with EKS Pod Identity for MySQL storage.

![EKS Argo CD Healthy and Synced](https://raw.githubusercontent.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-/main/docs/images/eks-argocd-healthy.png)

Argo CD showed Healthy and Synced with two frontend pods, one backend pod, MySQL and the gp3 persistent storage. I was able to access the application from my laptop using kubectl port-forward.

![Task Manager running on EKS](https://raw.githubusercontent.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-/main/docs/images/eks-task-manager.png)

I used temporary AWS CLI credentials rather than permanent access keys. The [CD repo](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-#aws-cli-authentication-short-lived-credentials) includes the login, STS identity check, kubeconfig commands and deployment steps.

[See the full AWS console screenshots and kind deployment proof](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-#live-deployment-proof).

## Run locally with Docker Compose

```bash
git clone https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App.git
cd Three-Tier-Kubernetes-App
cp .env.example.db .env.db
cp backend/.env.example backend/.env.backend
```

Set MYSQL_DATABASE to task_manager and choose a password in .env.db. In backend/.env.backend, set DB_HOST=mysql, DB_PORT=3306, DB_USER=root, DB_NAME=task_manager and DB_PASSWORD to the same password. The env files are ignored by Git.

```bash
docker compose up --build -d
docker compose ps
curl --fail http://localhost:8000/health
```

- Frontend: http://localhost:3000
- FastAPI docs: http://localhost:8000/docs
- Stop without deleting the database: docker compose down

MySQL sets the initial password when the database volume is first created. Changing an env variable doesn't automatically change the existing database password.

## Run tests

Backend (Python 3.11):

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
flake8 backend/app backend/tests
PYTHONPATH=backend coverage run -m pytest backend/tests -v
coverage report
```

Frontend (Node.js 24 as used by CI):

```bash
cd frontend
npm ci
npm run lint
npm test
npm run build
```

The pytest tests use SQLite to test API behavior without needing a MySQL server. SonarCloud uses the coverage reports from CI.

## Repository structure

```text
.
├── .github/workflows/        # PR and main CI
├── backend/                 # FastAPI, Dockerfile, tests
├── frontend/                # React, Dockerfile, Nginx, tests
├── monitoring-assests/       # Local monitoring screenshots
├── docker-compose.yml
└── sonar-project.properties
```

## Local monitoring

I also set up monitoring on my local cluster. I used Prometheus for metrics, Grafana for dashboards, Loki and Promtail for logs, and Discord notifications when the backend became unavailable.

```mermaid
flowchart LR
    K8s[Pods] --> Prom[Prometheus]
    K8s --> Agent[Promtail]
    Agent --> Loki[Loki]
    Prom --> Graf[Grafana]
    Loki --> Graf
    Graf --> Discord[Discord alert]
```

![Kubernetes pod metrics](monitoring-assests/grafana-k8s-pods-dashboards.png)

![Backend logs](monitoring-assests/grafana-loki-backend.png)

![Grafana alert](monitoring-assests/grafana-alert-firing.png)

| Alert fired | Alert resolved |
| --- | --- |
| ![Discord alert firing](monitoring-assests/discord-alert-firing.png) | ![Discord alert recovery](monitoring-assests/discord-alert-resolved.png) |

This monitoring setup was a separate local demo, not part of the EKS deployment or CI workflow. Promtail is a legacy log collector.

## What I verified and what's next

- CI passed all 10 jobs, including tests, SonarCloud, Trivy, Docker Hub push and the yq update.
- Argo CD synced the app on kind and EKS.
- The application works through port-forwarding on EKS.

The EKS cluster was created from the AWS console, not Terraform. This is a single-node lab, not a production-ready setup. For a production version, I'd add private worker networking, multiple nodes, an ALB with TLS, a dedicated database user or RDS, external secret management and application authentication.

