FROM node:alpine

WORKDIR /app

COPY local-tracker.js /app/local-tracker.js

ENV TRACKER_PORT=6969

EXPOSE 6969

CMD ["node", "/app/local-tracker.js"]
