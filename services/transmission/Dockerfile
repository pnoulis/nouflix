FROM lscr.io/linuxserver/transmission:latest

ENV PUID=1000 \
    PGID=1000 \
    TZ=Europe/Athens

EXPOSE 9091 51413 51413/udp

VOLUME ["/config", "/downloads", "/watch"]
