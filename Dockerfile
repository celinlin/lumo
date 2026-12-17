# Lumo — API + workers + built front in one container.
# Needs a persistent volume at /data (SQLite database + private files: CVs, generated PDFs, proofs).
FROM mcr.microsoft.com/playwright:v1.49.1-noble
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data SERVE_DIST=true PORT=8787
COPY package.json package-lock.json ./
RUN npm ci --include=dev && npm i --no-save --include=dev playwright@1.49.1   # same version as the base image browsers
COPY . .
RUN npx vite build
EXPOSE 8787
VOLUME ["/data"]
CMD ["npx", "tsx", "server/index.ts"]
