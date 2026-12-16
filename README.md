# Nouflix

Self-hosted movie server with built-in discovery, torrent downloads, subtitles,
and browser playback.

![Nouflix homepage](assets/homepage.png)

## Installation

Configure for production and start the Docker stack:

```bash
./configure --prod
make up
```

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

## Development

Configure the workspace (runs subproject configures recursively, installs pnpm
workspace dependencies, and generates all `Makefile`s, `compose.yaml`, and
service `Dockerfile`s from their `.in` templates) and build:

```bash
./configure
make dev
```

You can also configure a single subproject standalone (e.g. `cd videoclub &&
./configure`). Pass `--prod` for production builds (omitting dev/test Docker
services from `compose.yaml`), `--skip-port-check` to bypass host port
availability verification when services are already running, or
`--env-file=FILE` to load a custom `.env` file (defaults to root `.env`).

Start docker services (includes seeder & tracker when configured with `--dev`,
or production services only when configured with `--prod`):

```bash
make up
```

Run type-checks, linting, and tests across all subprojects:

```bash
make check
make lint-all
make test
```

Clean build artifacts (`make clean`) or reset generated `Makefile`s and
`node_modules` (`make distclean`):

```bash
make clean
make distclean
```

Stop Docker services:

```bash
make down
```
