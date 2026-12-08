# HypedCoin scanner + research recorder, for Railway (or any Docker host).
# The recording lives in /app/data: mount a volume there so it survives restarts.
FROM node:20-slim
WORKDIR /app
ENV NODE_OPTIONS=--max-old-space-size=768
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
ENV NODE_ENV=production
EXPOSE 8787
CMD ["npx", "tsx", "server/index.ts"]
