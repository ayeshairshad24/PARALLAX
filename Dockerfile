FROM node:22-bookworm-slim AS build
WORKDIR /opt/parallax
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm test && npm prune --omit=dev
FROM node:22-bookworm-slim
WORKDIR /opt/parallax
COPY --from=build /opt/parallax/node_modules node_modules
COPY --from=build /opt/parallax/dist dist
COPY --from=build /opt/parallax/public public
COPY --from=build /opt/parallax/package.json package.json
COPY data data
COPY scripts scripts
COPY evidence/lighting.json evidence/lighting.json
RUN chown -R node:node /opt/parallax/evidence
ENV HOST=0.0.0.0
USER node
EXPOSE 3000
CMD ["node","dist/main.js"]
