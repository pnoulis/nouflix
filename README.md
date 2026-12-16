# Nouflix

Self-hosted movie server with built-in discovery, torrent downloads, subtitles, and browser playback.

![Nouflix homepage](assets/homepage.png)

## Stack

- jellyfin (media server)
  Organizes and streams downloaded files
  alternatives: Plex
- prowlarr (indexer)
  Searches torrent trackers & Usenet indexers and exposes them through one unified API
  alternatives: Jackett
- nouflix (Media manager)
  alternatives: Radarr, Sonarr
- transmission (Download client)
  alternatives: qBittorrent
- subtitle synchronization
  ffsubsync
  alass
- subtitle indexers
  jellyfin subtitle plugins
  subliminal
  direct JSON APIs: OpenSubtitles.com REST API
  Subgen

## TODO

- [X] Create a list of metadata torrent sources / trackers / providers
  No need we used an indexer instead
- [X] Have a script that searches for a torrent in torrent providers
- [X] Create a list of metadata for subtitle providers
- [X] Have a script that searches for subtitles in subtitle providers

## Services
### torrent-client-leecher (transmission)
host: http://localhost:9092
guest: http://torrent-client-leecher:9091
endpoint: http://localhost:9092/transmission/web/

### torrent-client-seeder (transmission, `--dev` only)
host: http://localhost:9093
guest: http://torrent-client-seeder:9091

### torrent-tracker (nodejs server, `--dev` only)
host: http://localhost:6969/status
guest: http://torrent-tracker:6969/announce

### torrent-indexer (prowlarr)
host: http://localhost:9696/
guest: http://torrent-indexer:9696/

## Project Structure

- `common/` — Shared wire-contract types, query builders, and Typia validators (`nouflix-common`)
- `api/` — Nouflix JSON-RPC WebSocket API & media manager (`nouflix-api`)
- `videoclub/` — Nouflix movie discovery & request storefront (`nouflix-videoclub`)
- `services/` — Dockerized supporting service templates (`prowlarr`, `transmission`, `torrent-tracker`)
- `scripts/` — Shared configure helpers and standalone scripts (`configure-lib.sh`, `versions.sh`, `url.sh`, `ports.sh`, `user-id.sh`)
- `configure`, `Makefile.in`, `compose.yaml.in`, & `pnpm-workspace.yaml` — Top-level orchestrator and pnpm workspace for configuring, building, testing, and running the stack

## Development

Configure the workspace (runs subproject configures recursively, installs pnpm workspace dependencies, and generates all `Makefile`s, `compose.yaml`, and service `Dockerfile`s from their `.in` templates) and build:

```bash
./configure
make build
```

You can also configure a single subproject standalone (e.g. `cd videoclub && ./configure`). Pass `--prod` for production builds (omitting dev/test Docker services from `compose.yaml`), `--skip-port-check` to bypass host port availability verification when services are already running, or `--env-file=FILE` to load a custom `.env` file (defaults to root `.env`). Container `PUID`/`PGID` values are detected automatically at configure time via `id -u` and `id -g`.

The helper scripts can also be executed standalone:

```bash
./scripts/user-id.sh
./scripts/ports.sh 8080/tcp:API 51414/both:TRANSMISSION_PEER
```

Run the API, common watcher, and videoclub dev servers together:

```bash
make dev
```

Start supporting Docker services (includes seeder & tracker when configured with `--dev`, or production services only when configured with `--prod`):

```bash
make up
```

Run type-checks, linting, and tests across all subprojects:

```bash
make check
make lint-all
make test
```

Clean build artifacts (`make clean`) or reset generated `Makefile`s and `node_modules` (`make distclean`):

```bash
make clean
make distclean
```

Stop Docker services:

```bash
make down
```
