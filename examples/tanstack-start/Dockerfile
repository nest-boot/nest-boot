# Build from the repository root.
FROM node:24.21.0-bookworm-slim AS build
WORKDIR /workspace
ENV HUSKY=0
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json .nvmrc ./
COPY packages/ ./packages/
COPY examples/tanstack-start/package.json ./examples/tanstack-start/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm --filter @nest-boot/workspace --filter @nest-boot/example-tanstack-start... install --frozen-lockfile

COPY examples/tanstack-start/ ./examples/tanstack-start/
RUN pnpm turbo run build --filter=@nest-boot/example-tanstack-start
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm --filter @nest-boot/example-tanstack-start --config.inject-workspace-packages=true deploy --prod /out

FROM node:24.21.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3101
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /workspace/examples/tanstack-start/dist ./dist
USER node
EXPOSE 3101
CMD ["node", "dist/server/server.js"]
