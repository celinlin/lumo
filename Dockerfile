# Lumo — API + workers + built front in one container.
# Needs a persistent volume at /data (SQLite database + private files: CVs, generated PDFs, proofs).
# The Playwright 1.49.1 image ships Node 22.12, whose node:sqlite rejects a numbered parameter used twice (?1 ... ?1:
# "column index out of range", which broke GET /api/me in production). Take the node binary of the current Node 22.
FROM node:22-bookworm-slim AS node
FROM mcr.microsoft.com/playwright:v1.49.1-noble
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data SERVE_DIST=true PORT=8787
COPY package.json package-lock.json ./
RUN npm ci --include=dev && npm i --no-save --include=dev playwright@1.49.1   # same version as the base image browsers
COPY . .
RUN npx vite build
EXPOSE 8787
VOLUME ["/data"]
CMD ["npx", "tsx", "server/index.ts"]
