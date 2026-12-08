# Build context is the repository root.
FROM node:26-alpine AS build
WORKDIR /repo
RUN npm install --global pnpm@12.26.0
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@sdui/mocks..."
RUN pnpm --filter "@sdui/mocks..." run build
RUN pnpm --filter @sdui/mocks deploy --prod /out

FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
USER node
EXPOSE 4010
CMD ["node", "dist/server.js"]
