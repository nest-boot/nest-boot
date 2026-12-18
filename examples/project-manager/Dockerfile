# Build from the repository root.
FROM node:24.21.0-bookworm-slim AS build
WORKDIR /workspace
ENV HUSKY=0
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json .nvmrc ./
COPY packages/ ./packages/
COPY examples/project-manager/package.json ./examples/project-manager/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm --filter @nest-boot/workspace --filter @nest-boot/example-project-manager... install --frozen-lockfile

COPY examples/project-manager/ ./examples/project-manager/
RUN pnpm turbo run build --filter=@nest-boot/example-project-manager
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm --filter @nest-boot/example-project-manager --config.inject-workspace-packages=true deploy --prod /out

FROM node:24.21.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
ENV PATH="/app/node_modules/.bin:${PATH}"
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /workspace/examples/project-manager/dist ./dist
COPY --from=build /workspace/examples/project-manager/locales ./locales
USER node
EXPOSE 3000
CMD ["node", "dist/server/server.js"]
