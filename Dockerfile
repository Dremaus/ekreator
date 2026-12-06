FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=7318 \
    HOST=0.0.0.0 \
    EKREATOR_DATA=/data

COPY package.json ./
COPY server.mjs ./
COPY lib ./lib
COPY web ./web

RUN addgroup -S ekreator && adduser -S ekreator -G ekreator \
    && mkdir -p /data && chown -R ekreator:ekreator /data /app

USER ekreator
EXPOSE 7318

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:7318/api/health >/dev/null 2>&1 || exit 1

CMD ["node", "server.mjs"]
