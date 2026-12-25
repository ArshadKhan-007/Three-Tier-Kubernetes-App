# Three-tier Task Manager | CI & DevSecOps

**React · FastAPI · MySQL · Docker · GitHub Actions · Kubernetes · Argo CD**

[![PR CI](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/workflows/pr-ci.yml/badge.svg)](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/workflows/pr-ci.yml) [![Main CI](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/workflows/main-ci.yml/badge.svg?branch=main)](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/workflows/main-ci.yml) [![Docker Hub](https://img.shields.io/badge/Docker%20Hub-Container%20images-2496ED?logo=docker&logoColor=white)](https://hub.docker.com/r/arshadkhan007/3-tier-application)

A full-stack task manager built to demonstrate secure continuous integration and GitOps-based delivery. The application supports listing, creating and deleting tasks. This repository owns application code, tests, Docker images and CI; the separate deployment repository owns Kubernetes manifests.

**[Deployment / CD repository ↗](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-)** · **[Verified main pipeline ↗](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/runs/51796007925)**

## Architecture at a glance

```mermaid
flowchart TD
    Dev([Developer]) --> PR[Pull request]
    PR --> Check[PR CI: tests, scans and smoke checks]
    Check --> Review[Review and merge to main]
    Review --> CI[Main CI: tests, scans and quality gate]
    CI --> Images[Build and scan both Docker images]
    Images --> Hub[(Docker Hub<br/>SHA-tagged images)]
    Hub --> YQ[yq: update both image references]
    YQ --> CD[GitOps repository<br/>K8s manifests on main]
    CD --> Argo[Argo CD<br/>watch and reconcile]
    Argo --> K8s[Kubernetes cluster<br/>frontend / backend / MySQL]
    Hub -.->|image pulls| K8s
    classDef ci fill:#dbeafe,stroke:#2563eb,color:#172554;
    classDef release fill:#dcfce7,stroke:#16a34a,color:#14532d;
    classDef gitops fill:#ede9fe,stroke:#7c3aed,color:#3b0764;
    class PR,Check,Review,CI,Images ci;
    class Hub,YQ release;
    class CD,Argo,K8s gitops;
```

Argo CD is configured separately to watch the manifest repository. GitHub Actions never needs direct access to the cluster. The current main CI run has successfully published both images and committed their new tags to the CD repository; the Argo CD reconciliation for that revision is not yet verified.

## Technology stack

| Layer | Tools |
| --- | --- |
| Web UI | React, Vite, Axios, Nginx reverse proxy |
| REST API | FastAPI, SQLAlchemy, PyMySQL, Uvicorn |
| Data | MySQL 8 |
| Containerization | Docker, Docker Compose, non-root frontend and backend images |
| CI / code quality | GitHub Actions, pytest, coverage.py, Flake8, Vitest, ESLint, SonarCloud |
| Security | Gitleaks, Trivy filesystem and container image scans |
| Release / GitOps | Docker Hub, yq v4, commit-SHA tags, Argo CD |
| Observability (local demo) | Prometheus, Grafana, Loki, Promtail, Discord alerts |

## CI pipeline

```mermaid
flowchart TD
    Start([Push to main / manual run on main]) --> G[Gitleaks]
    G --> BE[Backend<br/>Flake8 + pytest + coverage]
    G --> FE[Frontend<br/>ESLint + Vitest + build]
    G --> FS[Trivy filesystem]
    BE --> SQ[SonarCloud scan + Quality Gate]
    FE --> SQ
    FS --> Gate{All checks passed?}
    SQ --> Gate
    Gate -->|Yes| BF[Build and scan frontend image]
    Gate -->|Yes| BB[Build and scan backend image]
    Gate -->|No| Stop([Stop release])
    BF --> AF[Save scanned image artifact]
    BB --> AB[Save scanned image artifact]
    AF --> ScanGate{Both image scans passed?}
    AB --> ScanGate
    ScanGate -->|Yes| PF[Load and push frontend]
    ScanGate -->|Yes| PB[Load and push backend]
    ScanGate -->|No| Stop
    PF --> Both{Both pushes successful?}
    PB --> Both
    Both -->|Yes| Promote[yq update + single GitOps commit]
    Both -->|No| Stop
    Promote --> Done([New desired state in Git])
    classDef checks fill:#dbeafe,stroke:#2563eb,color:#172554;
    classDef publish fill:#dcfce7,stroke:#16a34a,color:#14532d;
    classDef reject fill:#fee2e2,stroke:#dc2626,color:#7f1d1d;
    class G,BE,FE,FS,SQ,BF,BB checks;
    class AF,AB,PF,PB,Promote,Done publish;
    class Stop reject;
```

| Stage | Pull request | Push to main |
| --- | :---: | :---: |
| Gitleaks secret detection | ✓ | ✓ |
| Backend and frontend lint, tests, coverage | ✓ | ✓ |
| Trivy filesystem scan | ✓ | ✓ |
| Container smoke checks (non-root UID, frontend HTTP response) | ✓ | — |
| SonarCloud Quality Gate | — | ✓ |
| Build + Trivy image scanning (both components) | ✓ | ✓ |
| Publish scanned images to Docker Hub | — | ✓ |
| Update CD manifests with yq | — | ✓ |

- [PR CI workflow](.github/workflows/pr-ci.yml) validates changes before merge without publishing images or changing deployment state.
- [Main CI workflow](.github/workflows/main-ci.yml) repeats checks and publishes only after all required gates pass. Markdown-only changes and monitoring screenshots are ignored on main pushes.
- Trivy blocks fixable HIGH and CRITICAL findings according to its configured policy; it does not guarantee that every vulnerability is absent.
- The exact images scanned in main CI are saved as artifacts, then loaded for publication rather than rebuilt.
- Each release uses `frontend-<commit SHA>` and `backend-<commit SHA>` tags, avoiding `latest` and making releases traceable. Both manifest edits land in one commit; stale promotion is skipped if newer application or CI changes exist.

## GitOps promotion with yq

After both Docker Hub pushes succeed, GitHub Actions checks out the CD repository, validates the expected container names and image repositories, and updates only the two deployment image references with `yq`. The two edits are committed and pushed together to `main` in the CD repository.

```yaml
# Example: K8s/frontend/deployment.yml in the CD repository
containers:
  - name: frontend
    image: arshadkhan007/3-tier-application:frontend-<commit-sha>
```

See the [successful promotion commit](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-/commit/f2d19e25dfb65bedf9f6f6820d3d716bdf852ca0) for a real example.

### GitHub Actions secrets

Set these in **Settings → Secrets and variables → Actions** in the application repository.

| Secret | Purpose |
| --- | --- |
| `SONAR_TOKEN` | Analyze the SonarCloud project |
| `SONAR_HOST_URL` | `https://sonarcloud.io` |
| `DOCKERHUB_TOKEN` | Push access to `arshadkhan007/3-tier-application` |
| `GITOPS_TOKEN` | Fine-grained GitHub token, limited to the CD repository with Contents read/write |

The default workflow token has read-only repository permissions. The separate GitOps token grants only the required cross-repository write access. Configure the SonarCloud project using [sonar-project.properties](sonar-project.properties) and disable automatic analysis when using CI-based analysis. Never commit real credentials.

## Application architecture

```mermaid
flowchart LR
    Client([Browser]) -->|HTTP| Web[React + Nginx]
    Web -->|/api/v1| API[FastAPI :8000]
    API -->|SQLAlchemy / PyMySQL| DB[(MySQL :3306)]
    DB --- Disk[(Persistent storage)]
    classDef web fill:#dbeafe,stroke:#2563eb,color:#172554;
    classDef data fill:#fef3c7,stroke:#d97706,color:#78350f;
    class Web,API web;
    class DB,Disk data;
```

The frontend serves the React SPA and proxies API requests through Nginx, keeping frontend and API requests on the same browser origin. The backend creates the tasks table when its API module initializes and uses SQLAlchemy sessions to manage database access. The app has no authentication or edit endpoint.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | API process health (not a DB connectivity check) |
| GET | `/api/v1/items` | List tasks |
| POST | `/api/v1/items` | Create a task with `{"title":"..."}` |
| DELETE | `/api/v1/items/{id}` | Delete a task; 404 if missing |

## Repository layout

```text
.
├── .github/workflows/
│   ├── pr-ci.yml
│   └── main-ci.yml
├── backend/
│   ├── app/              # API, models, schemas, database and dependencies
│   ├── tests/            # pytest API coverage
│   ├── Dockerfile
│   └── requirements*.txt
├── frontend/
│   ├── src/              # React components, hooks and API services
│   ├── tests/            # Vitest tests
│   ├── Dockerfile
│   └── nginx.conf.template
├── monitoring-assests/   # Observability demo screenshots
├── docker-compose.yml
└── sonar-project.properties
```

## Run locally using Docker Compose

Requires Docker and Docker Compose. Clone this repository:

```bash
git clone https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App.git
cd Three-Tier-Kubernetes-App
cp .env.example.db .env.db
cp backend/.env.example backend/.env.backend
```

Set `MYSQL_DATABASE=task_manager` and a unique `MYSQL_ROOT_PASSWORD` in `.env.db`. Set `DB_HOST=mysql`, `DB_PORT=3306`, `DB_USER=root`, `DB_NAME=task_manager`, and the same password as `DB_PASSWORD` in `backend/.env.backend`. These local env files are excluded from Git; use a password safe for the current database URL format.

```bash
docker compose up --build -d
docker compose ps
curl --fail http://localhost:8000/health
```

- Frontend: <http://localhost:3000>
- FastAPI Swagger UI: <http://localhost:8000/docs>
- Stop the stack without deleting the database: `docker compose down`.

MySQL initializes its password only on first use of a fresh volume. Do not remove an existing volume just to change an environment variable.

## Run tests

```bash
# From the repository root; Python 3.11
python -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
flake8 backend/app backend/tests
PYTHONPATH=backend coverage run -m pytest backend/tests -v
coverage report

# Frontend; Node.js 24 as used in CI
cd frontend
npm ci
npm run lint
npm test
npm run build
```

Backend unit tests use SQLite to isolate API behavior; they do not validate real MySQL connectivity. Frontend tests check task UI behavior and API handling. Coverage reports feed SonarCloud during main CI.

## Kubernetes deployment

The [CD repository](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App-CD-) contains the namespace, services, deployments, MySQL StatefulSet, ConfigMap and storage manifests, along with instructions to supply the database Secret and configure Argo CD. The deployment target is a local kind cluster; no cloud infrastructure is required by this repository.

## Observability demo

The repository includes screenshots from the separate local monitoring setup: Prometheus for infrastructure metrics, Grafana for dashboards and alert rules, Loki and Promtail for logs, and Discord for backend availability notifications. Monitoring is not provisioned by the CI/CD manifests.

```mermaid
flowchart LR
    Pods[Kubernetes workloads] -->|metrics and pod state| Prom[Prometheus]
    Pods -->|container logs| Agent[Promtail]
    Agent --> Loki[Loki]
    Prom --> Graf[Grafana]
    Loki --> Graf
    Graf -->|backend replicas below 1| Discord[Discord alert]
```

### Kubernetes pod metrics

![Grafana Kubernetes pod metrics](monitoring-assests/grafana-k8s-pods-dashboards.png)

### Application logs

![FastAPI backend logs in Grafana Loki](monitoring-assests/grafana-loki-backend.png)

### Alert firing and recovery

![Grafana backend availability alert](monitoring-assests/grafana-alert-firing.png)

| Alert fired | Alert resolved |
| --- | --- |
| ![Discord firing](monitoring-assests/discord-alert-firing.png) | ![Discord resolved](monitoring-assests/discord-alert-resolved.png) |

The screenshots document a previous local demo (Promtail is a legacy log collector). The CI pipeline does not install or validate this stack.

## Scope and verification

- Verified: the [main CI run](https://github.com/ArshadKhan-007/Three-Tier-Kubernetes-App/actions/runs/51796007925) passed all 10 jobs, including quality gate, image scans, Docker Hub publication and the yq manifest update.
- Out of scope for CI: cluster reconciliation, live MySQL integration, and application-level authorization; see the CD repository for deployment verification.
- Production adaptations: replace hostPath storage with cloud CSI or a managed database, use a dedicated least-privilege database account, remove credential fallbacks, manage Secrets externally, and add authenticated access and application metrics.

## License

No license file is currently provided.
