# Build from the repository root.
ARG APP_DIR=examples/project-manager

FROM node:24.21.0-bookworm-slim AS build
WORKDIR /workspace
ENV HUSKY=0
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json .nvmrc ./
COPY packages/ ./packages/
ARG APP_DIR
COPY ${APP_DIR}/package.json ./${APP_DIR}/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm --filter @nest-boot/workspace --filter @nest-boot/example-project-manager... install --frozen-lockfile

COPY ${APP_DIR}/ ./${APP_DIR}/
RUN pnpm turbo run build --filter=@nest-boot/example-project-manager
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm --filter @nest-boot/example-project-manager --config.inject-workspace-packages=true deploy --prod /out

FROM node:24.21.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
ENV PATH="/app/node_modules/.bin:${PATH}"
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
ARG APP_DIR
COPY --from=build /workspace/${APP_DIR}/dist ./dist
COPY --from=build /workspace/${APP_DIR}/locales ./locales
COPY --from=build /workspace/${APP_DIR}/mastra/skills ./mastra/skills
USER node
EXPOSE 3000
CMD ["node", "dist/server/server.js"]
