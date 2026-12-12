# Nouflix

Host code and configuration and documentation for setting up streaming movies
for my family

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

### torrent-client-seeder (transmission, `test` profile)
host: http://localhost:9093
guest: http://torrent-client-seeder:9091

### torrent-tracker (nodejs server, `test` profile)
host: http://localhost:6969/status
guest: http://torrent-tracker:6969/announce

### torrent-indexer (prowlarr)
host: http://localhost:9696/
guest: http://torrent-indexer:9696/

## Development
Start in testing mode:

```bash
docker compose --profile test up -d
```
