FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server.mjs video.html ./
ENV NODE_ENV=production
USER node
EXPOSE 10000
CMD ["node","server.mjs"]
