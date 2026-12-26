FROM node:22-bookworm-slim AS build

WORKDIR /app

RUN npm install -g bun

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile

COPY . .

RUN npm run build

FROM node:22-bookworm-slim AS production

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY --from=build --chown=node:node /app /app

USER node

EXPOSE 8080

CMD ["npm", "start"]
