FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY packages/db packages/db
COPY packages/client packages/client
COPY packages/core packages/core
COPY apps/api apps/api
RUN pnpm install --frozen-lockfile --filter @geodo/api...
RUN pnpm --filter "@geodo/api..." build
RUN pnpm --filter @geodo/api deploy --legacy --prod /out

FROM node:24-slim AS runtime
ENV NODE_ENV=production PORT=3000 FILES_DIR=/data/files
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/dist ./dist
RUN mkdir -p /data/files && chown -R node:node /data /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
