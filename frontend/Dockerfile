FROM node:24-slim AS build
WORKDIR /srv
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# The built website contains everything it needs, so the final image has no node_modules.
FROM node:24-slim
WORKDIR /srv
ENV NODE_ENV=production
COPY --from=build /srv/dist/frontend .
USER node
EXPOSE 4000
CMD ["node", "server/server.mjs"]
