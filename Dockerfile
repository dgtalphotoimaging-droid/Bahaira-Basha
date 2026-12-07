# syntax=docker/dockerfile:1
FROM node:22-alpine

WORKDIR /app

# dependencies first so the layer caches
COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev

# the game itself — every page the server can serve
COPY *.html server.js ./

# accounts live here; mount a volume over it in production
RUN mkdir -p /app/data && chown -R node:node /app

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

# run as the unprivileged user that ships with the image
USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
