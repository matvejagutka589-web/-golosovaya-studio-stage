# Local speech recognition is built from the open-source whisper.cpp project.
# A ~57 MiB multilingual base-q5_1 model runs on CPU without an ASR API key.
FROM debian:bookworm-slim AS whisper-build
RUN apt-get update && apt-get install -y --no-install-recommends git cmake g++ make curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN git clone --depth 1 --branch v1.9.4 https://github.com/ggml-org/whisper.cpp.git
RUN cmake -S whisper.cpp -B whisper.cpp/build -DCMAKE_BUILD_TYPE=Release -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF \
 && cmake --build whisper.cpp/build --config Release --target whisper-cli -j 2
RUN mkdir -p /opt/studio-asr && curl --fail --location --retry 3 --retry-delay 2 https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin -o /opt/studio-asr/ggml-base-q5_1.bin \
 && echo "a3733eda680ef76256db5fc5dd9de8629e62c5e7  /opt/studio-asr/ggml-base-q5_1.bin" | sha1sum -c -

FROM node:22-bookworm-slim AS assets-build
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /assets
COPY motion-assets-entry.js studio-assets-build.mjs studio-rig-map.mjs studio-scenery-catalog.mjs studio-performance.mjs studio-scene-density.mjs studio-drama.mjs studio-face.mjs studio-realistic-cast.mjs studio-set-materials.mjs studio-gait.mjs studio-contact.mjs studio-cinema-light.mjs studio-architecture.mjs studio-outdoor.mjs studio-photo-materials.mjs ./
RUN npm install --no-save --no-package-lock three@0.180.0 esbuild@0.25.10 && ./node_modules/.bin/esbuild motion-assets-entry.js --bundle --format=esm --minify --outfile=motion-assets.bundle.js && node studio-assets-build.mjs && node studio-photo-materials.mjs

FROM node:22-bookworm-slim AS studio-app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng fonts-dejavu-core ca-certificates util-linux && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY free-illustration.mjs free-music.mjs free-music-ui.js free-pipeline-ui.js free-topic-ui.js parallax-video.mjs camera-motion.mjs smart-framing.mjs clip-pacing.mjs voice-handoff.mjs studio-preflight.mjs free-commons.mjs free-commons-video.mjs free-stack.mjs studio-storage.mjs client-orders.mjs client-deliverables.mjs motion-final-quality.mjs motion-narration.mjs motion-topic.mjs stripe-checkout.mjs production-budget.mjs production-queue.mjs server.mjs asr.mjs script-align.mjs quality.mjs editorial-media.mjs hook-quality.mjs voice-master.mjs audio-mix.mjs scene-timing.mjs captions.mjs images.mjs writer.mjs video-provider.mjs video-live-qa.mjs live-provider-qa.mjs qa.mjs pwa-icon.mjs video.html motion-lab.html motion-engine.js motion-director.js motion-lab-ui.js motion-cinema.js motion-soundscape.js motion-audio-mixer.js motion-quality.js motion-offline-export.js motion-3d.js voice-share-sw.js voice-inbox.js free-qwen.js free-archive-plan.js free-commons-ui.js free-local-image.js free-local-image-ui.js free-image-batch-ui.js free-image-quality.js free-scene-prompt.js free-image-upscale.js free-gpu-kit.js free-gpu-kit-ui.js gpu-zimage-runner.py free-wan-motion-kit.js free-wan-motion-ui.js gpu-wan-runner.py wan-free-colab.ipynb wan-motion-verify.mjs wan-motion-quality.mjs client.html client-orders-portal.js client-orders-admin-ui.js free-person-cutout.js free-parallax-ui.js voice-handoff.html manifest.webmanifest studio-icon.svg ./
COPY free-start/ ./free-start/
COPY --from=assets-build /assets/motion-assets.bundle.js ./motion-assets.bundle.js
COPY --from=assets-build /assets/studio-assets/ ./studio-assets/
COPY --from=whisper-build /src/whisper.cpp/build/bin/whisper-cli /usr/local/bin/whisper-cli
COPY --from=whisper-build /opt/studio-asr/ggml-base-q5_1.bin /opt/studio-asr/ggml-base-q5_1.bin
ENV NODE_ENV=production
ENV STUDIO_ASR_BIN=/usr/local/bin/whisper-cli
ENV STUDIO_ASR_MODEL=/opt/studio-asr/ggml-base-q5_1.bin
# Railway mounts persistent volumes as root. Set ownership once, then run the app as unprivileged node.
USER root
EXPOSE 10000
CMD ["sh","-c","if [ -d /data ]; then chown node:node /data; fi; exec runuser -u node -- node server.mjs"]

# Isolated visual acceptance stage. Chromium is NOT included in production.
FROM studio-app AS studio-visual-proof
RUN apt-get update && apt-get install -y --no-install-recommends chromium curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /qa
COPY studio-asset-browser-proof.mjs studio-realistic-audit.mjs studio-rig-map.mjs studio-realistic-cast.mjs ./
RUN mkdir -p /proof && node studio-realistic-audit.mjs
# Mandatory real-render acceptance, including a native Full HD audio proof.
# Exhaustive multi-theme QA remains available via STUDIO_QA_MODE=full.
ARG STUDIO_QA_MODE=smoke
ARG STUDIO_FULLHD_QA=1
ARG STUDIO_LONG_QA=1
RUN npm install --no-save --no-package-lock playwright-core@1.56.1 && mkdir -p /proof && STUDIO_QA_MODE=$STUDIO_QA_MODE STUDIO_FULLHD_QA=$STUDIO_FULLHD_QA STUDIO_LONG_QA=$STUDIO_LONG_QA timeout $(if [ "$STUDIO_LONG_QA" = 1 ]; then echo 3600s; else echo 1200s; fi) node studio-asset-browser-proof.mjs

FROM studio-app AS production
COPY --from=studio-visual-proof /proof/ /app/studio-visual-proof/
COPY --from=studio-visual-proof /app/studio-assets/pilot/ /app/studio-assets/pilot/
ENV STUDIO_REALISTIC_PILOT=1
# Keep proof files, avoid base64 images and delays in build logs.
RUN node -e 'const fs=require("fs");const p="/app/studio-visual-proof";for(const n of fs.readdirSync(p))console.log("STUDIO_PROOF_FILE",n,fs.statSync(p+"/"+n).size)'
