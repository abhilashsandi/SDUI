# Build context is the repository root.
FROM node:26-alpine AS build
WORKDIR /repo
RUN npm install --global pnpm@12.26.0
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm install --offline --frozen-lockfile --filter "@sdui/web..."
RUN NEXT_OUTPUT=standalone pnpm --filter "@sdui/web..." run build

FROM node:26-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
