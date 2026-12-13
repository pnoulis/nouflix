# Nouflix Build & Configure Architecture

Nouflix uses a two-phase, Autotools-inspired build system (`./configure` + `m4
-P` templates + GNU `make`) over a `pnpm` monorepo and Docker Compose.

- **Tracked templates (`*.in`)** define the build and container rules
(`Makefile.in`, `compose.yaml.in`, `services/*/Dockerfile.in`).
- **Generated files** (`Makefile`, `compose.yaml`, `services/*/Dockerfile`,
`services/*/rootfs/`) are produced per-machine by `./configure` and `make
install`, and are gitignored.
- **Docker is excluded from app development**: in `--dev`, `api` and `videoclub`
run natively on the host; in `--prod`, they are packaged as Docker Compose
services via `make install` + `DESTDIR`.

---

## 1. Repository Layout

| Path                                          | Role                                                                                                                                  |
|:----------------------------------------------|:--------------------------------------------------------------------------------------------------------------------------------------|
| `common/` (`nouflix-common`)                  | Shared wire-contract types, query builders, and pre-compiled Typia validators (`workspace:*`).                                        |
| `api/` (`nouflix-api`)                        | Node.js ESM JSON-RPC WebSocket server & media manager.                                                                                |
| `videoclub/` (`nouflix-videoclub`)            | React storefront bundled into static browser assets.                                                                                  |
| `services/`                                   | `Dockerfile.in` templates for `prowlarr`, `transmission`, `torrent-tracker` (`--dev`), `api` (`--prod`), and `videoclub` (`--prod`).  |
| `scripts/`                                    | Shared Bash library sourced by all `configure` scripts: `configure-lib.sh`, `versions.sh`, `url.sh`, `user-id.sh`, `ports.sh`.        |
| `configure`, `Makefile.in`, `compose.yaml.in` | Root orchestrator: configures all subprojects, validates host ports, installs workspace deps once, and renders root/Docker templates. |

Each subproject owns its own `./configure` and `Makefile.in` and can be configured and built standalone (`cd api && ./configure && make build`) or orchestrated from the root.

---

## 2. Configure Phase (`./configure`)

```mermaid
flowchart LR
  CLI["CLI flags + env + .env"] --> TOOL["1. Toolchain checks<br/>(versions.sh)"]
  TOOL --> SUB["2. Subproject configures<br/>(common, api, videoclub --skip-install)"]
  SUB --> CFG["3. Env, URI & UID/GID resolution<br/>(url.sh, user-id.sh)"]
  CFG --> PORTS["4. Host port checks<br/>(ports.sh)"]
  PORTS --> DEPS["5. pnpm install<br/>(root workspace, once)"]
  DEPS --> M4["6. m4 -P template rendering<br/>(Makefiles, compose.yaml, Dockerfiles)"]
```

### Execution order (root `./configure`)
1. **Parse CLI options**:
- `--dev` (default) / `--prod`: selects build `MODE` (`development` or `production`).
- `--node-env=ENV`: sets `NODE_ENV` independently of `MODE` (defaults to resolved `MODE`).
- `--env-file=FILE`: loads configuration from `FILE` and forwards the resolved absolute path to subprojects.
- `--skip-install`: skips `pnpm install`.
- `--skip-port-check`: skips host port availability checks (e.g., when re-configuring while services are running).
2. **Verify toolchain (`scripts/versions.sh`)**: Locates required binaries and validates versions using `*` wildcard matching (`bash 5.*`, `m4 1.4.*`, `node 26.11.1`, `pnpm 12.*`, `docker 29.*`, plus `id` at root and `install` in `videoclub`). Each subproject checks its own toolchain.
3. **Configure subprojects**: Recursively runs `./configure --skip-install` in `common/`, `api/`, and `videoclub/`, forwarding `--dev`/`--prod`, `--node-env`, and `--env-file`.
4. **Load environment & resolve config**:
- Precedence: **process environment > `--env-file` (or local `.env`) > root `.env`**.
- **Fail-fast policy**: missing required URIs, secrets, ports, or build env vars abort immediately—no silent runtime fallbacks.
- **Secrets (`SECRET_*`)**: sensitive variables (`SECRET_TMDB_API_KEY`, `SECRET_OPENSUBS_API_KEY`, `SECRET_PROWLARR_API_KEY`) must use the `SECRET_` prefix, are validated via `require_secret`, are never logged in summaries, and are never baked into `api` Docker image layers.
- **Runtime UID/GID (`scripts/user-id.sh`)**: `PUID` and `PGID` are always computed via `id -u` / `id -g`; any preset values in `.env` are ignored.
5. **Resolve service URIs (`scripts/url.sh`)**:
- Convention: `{SERVICE}_{PROTOCOL}_URI` with optional `{SERVICE}_{PROTOCOL}_PORT` override (the explicit port wins over any port embedded in the URI).
- `resolve_service_uri` parses each URI and defines all 10 components (`URI`, `SCHEME`, `ORIGIN`, `HOST`, `PORT`, `USERNAME`, `PASSWORD`, `PATH`, `QUERY`, `FRAGMENT`), all exported to `m4` as `__<PREFIX>_<COMPONENT>__`.
- `Makefile.in` files export only the specific variables that subproject needs.
6. **Check host ports (`scripts/ports.sh`)**: Verifies all active host port bindings for internal collisions, OS privileged/reserved port limits, live socket occupancy (`ss`/`lsof`), and an actual TCP/UDP bind probe. In `--prod`, `NOUFLIX_API_WS_PORT` and `VIDEOCLUB_HTTP_PORT` are always checked regardless of hostname because Compose binds them locally.
7. **Install workspace dependencies**: Runs a single root `pnpm install` with `NODE_ENV=development` (so build-time `devDependencies` remain available in `--prod`, using `--frozen-lockfile` in `--prod`).
8. **Render templates (`m4 -P`)**: Atomically renders `Makefile`, `compose.yaml`, and active `services/*/Dockerfile` templates. Mode-specific Dockerfiles are cleaned up when switching modes (`services/torrent-tracker/Dockerfile` exists only in `--dev`; `services/{api,videoclub}/Dockerfile` exist only in `--prod`).

---

## 3. Build Phase (`make build`)

All three subprojects target `ECMA_VERSION = esnext` (preserving `with { type: "json" }` import attributes under Node 26) and assert required build env vars via `node:assert/strict` in `esbuild.config.mjs`.

| Subproject | Output strategy | Dev (`--dev`) | Prod (`--prod`) |
| :--- | :--- | :--- | :--- |
| **`common`** | Per-file ESM via Make pattern rules (`build/src/%.js`) + `tsc --emitDeclarationOnly` (`build/src/*.d.ts`) | Sourcemaps (`.js.map` + `.d.ts.map`), unminified | `minifySyntax`, `minifyWhitespace`, no sourcemaps, `--declarationMap false`, `legalComments: "none"`, folds `process.env.MODE` |
| **`api`** | Per-file ESM via Make pattern rules (`build/src/%.js`) with `unplugin-typia` | Sourcemaps, unminified | Same as `common` (identifiers kept unmangled for readable server stack traces; Make handles incremental rebuilds) |
| **`videoclub`** | Single browser bundle (`bundle: true`) → `build/{index.html,app.js,app.css}` | `jsxDev: true`, sourcemaps, unminified; `--serve` dev server | Full `minify: true`, `treeShaking: true`, `jsxDev: false`, `drop: ["debugger"]`, no sourcemaps, folds both `process.env.NODE_ENV` and `process.env.MODE`, clears `BUILDIR` before building |

### Build rules & conventions
- **Dependency ordering**: Root `Makefile.in` enforces `build-common` as a prerequisite for `build-api`, `build-videoclub`, `check-api`, `check-videoclub`, `test-api`, `test-videoclub`, `install-api`, and `install-videoclub`.
- **Uniform Makefiles**: Dev/test targets (`test`, `check`, `lint`, `format`, `dev`) are kept available in both modes rather than gated out via `m4_ifelse`; callers invoke the targets they need.
- **Tests**: `common` and `videoclub` run TypeScript tests directly via `node --test`. `api` runs a `build-tests` step first because `api/src/subtitles/opensubs.ts` uses Typia compile-time transforms.
- **Cleaning**:
- `make clean` removes `*/build/` and `services/{api,videoclub}/rootfs/`.
- `make distclean` additionally removes generated `Makefile`s, `compose.yaml`, `services/*/Dockerfile`, and all `node_modules/`.

---

## 4. Production Packaging & Docker (`make install` + `DESTDIR`)

In `--prod`, builds happen natively on the host and are staged into a container-mirrored rootfs tree via GNU `make install` + `DESTDIR`/`PREFIX` so each Dockerfile needs only a single `COPY rootfs/ /`.

```mermaid
flowchart LR
  B["make build<br/>(common -> api & videoclub)"] --> IA["api: make install<br/>pnpm deploy --prod -> DESTDIR/opt/nouflix-api"]
  B --> IV["videoclub: make install<br/>install -> DESTDIR/usr/share/nginx/html"]
  IA --> DA["services/api/Dockerfile<br/>node:26.11.1-slim (USER node, :8080)<br/>COPY rootfs/ /"]
  IV --> DV["services/videoclub/Dockerfile<br/>nginxinc/nginx-unprivileged:alpine (:8080)<br/>COPY rootfs/ /"]
```

### How each service is staged
- **`api` (`PREFIX ?= /opt/nouflix-api`)**:
- Uses `pnpm --filter nouflix-api deploy --prod --ignore-scripts --prefer-offline "$(DESTDIR)$(PREFIX)"` followed by `chmod -R a+rX`.
- `pnpm deploy --prod` prunes all `devDependencies`, materializes `nouflix-common` (`workspace:*`), and rewrites `node_modules` symlinks so the staged directory is completely self-contained.
- Both `common/package.json` and `api/package.json` set `"files": ["build/src"]` so `pnpm deploy` includes compiled JS (overriding `/build/` in `.gitignore`) and excludes `.ts` sources, `tests/`, `build/tests/`, and config files.
- **`videoclub` (`PREFIX ?= /usr/share/nginx/html`)**:
- Uses coreutils `install -d -m 0755` and `install -m 0644` to stage only `index.html`, `app.js`, and `app.css`.
- **Root `make install`**:
- Defaults `DESTDIR` to `services/api/rootfs` and `services/videoclub/rootfs` (or honors an explicit `make install DESTDIR=/path` override).
- In `--prod`, `make up` depends on `install` and runs `docker compose up -d --build`.

### Container runtime & networking (`compose.yaml.in`)
- **Non-root images, internal port `8080`**:
- `nouflix/api`: `node:__NODE_VERSION__-slim`, `USER node`, binds `0.0.0.0:8080`
  internally (published to `__NOUFLIX_API_WS_PORT__:8080`), direct `node` `CMD`
  for clean `SIGTERM` handling.
- `nouflix/videoclub`: `nginxinc/nginx-unprivileged:alpine`, serves
  `/usr/share/nginx/html` on `:8080` (published to
  `__VIDEOCLUB_HTTP_PORT__:8080`).
- **Runtime secrets & internal Compose routing**:
- `nouflix/api` image layers contain no secrets; `compose.yaml` injects
  `SECRET_OPENSUBS_API_KEY`, `SECRET_PROWLARR_API_KEY`, and
  `TRANSMISSION_HTTP_URI` via `environment:`.
- Root `./configure --prod` derives internal Compose URIs for `api` while
  keeping `.env` host ports and browser-facing URIs unchanged:
- Prowlarr: `http://prowlarr:9696` (using a `prowlarr` network alias on
  `torrent-indexer` to satisfy Prowlarr's `<AllowedHosts>`).
- Transmission:
  `http://[user:pass@]torrent-client-leecher:9091/transmission/rpc` (preserving
  any credentials/path from `TRANSMISSION_HTTP_URI`).
- **Mode-gated Compose services**:
- Always present: `torrent-indexer` (Prowlarr), `torrent-client-leecher`
  (Transmission).
- `--dev` only: `torrent-client-seeder`, `torrent-tracker`.
- `--prod` only: `api`, `videoclub`.

---

## 5. Command Reference

| Command                                      | Effect                                                                                                             |
|:---------------------------------------------|:-------------------------------------------------------------------------------------------------------------------|
| `./configure`                                | Configure root + all subprojects for `--dev`, check ports, run workspace `pnpm install`, render templates.         |
| `./configure --prod`                         | Configure for `--prod` (locked install, prod esbuild optimizations, prod Compose & `api`/`videoclub` Dockerfiles). |
| `make install-deps`                          | Run `NODE_ENV=development pnpm install` without re-running `./configure`.                                          |
| `make build`                                 | Build `common`, then `api` and `videoclub` (incremental via Make for `common`/`api`).                              |
| `make dev`                                   | Start `common`, `api`, and `videoclub` watchers/dev servers natively on the host.                                  |
| `make check` / `make lint-all` / `make test` | Run TypeScript checks, ESLint (`--max-warnings=0`), and test suites across all subprojects.                        |
| `make install [DESTDIR=...]`                 | Build and stage `api` and `videoclub` runtime rootfs trees (`services/{api,videoclub}/rootfs` by default).         |
| `make up` / `make down`                      | Start/stop Compose services (in `--prod`, `make up` runs `make install` and passes `--build`).                     |
| `make clean` / `make distclean`              | Remove build/rootfs artifacts (`clean`) or reset all generated files and `node_modules` (`distclean`).             |
