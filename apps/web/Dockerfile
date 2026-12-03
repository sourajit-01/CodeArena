FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts/monaco.mjs scripts/monaco.mjs
RUN npm ci
COPY . .
ARG ARENA_API_ORIGIN=http://backend:8080
ENV ARENA_API_ORIGIN=$ARENA_API_ORIGIN NEXT_TELEMETRY_DISABLED=1 ARENA_STANDALONE=true
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
