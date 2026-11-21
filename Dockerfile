# Local speech recognition is built from the open-source whisper.cpp project.
# The ~75 MiB multilingual 'tiny' model runs on CPU and does not need an ASR API key.
FROM debian:bookworm-slim AS whisper-build
RUN apt-get update && apt-get install -y --no-install-recommends git cmake g++ make curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN git clone --depth 1 --branch v1.9.4 https://github.com/ggml-org/whisper.cpp.git
RUN cmake -S whisper.cpp -B whisper.cpp/build -DCMAKE_BUILD_TYPE=Release -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF \
 && cmake --build whisper.cpp/build --config Release --target whisper-cli -j 2
RUN mkdir -p /opt/studio-asr && curl --fail --location --retry 3 --retry-delay 2 https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin -o /opt/studio-asr/ggml-tiny.bin \
 && echo "bd577a113a864445d4c299885e0cb97d4ba92b5f  /opt/studio-asr/ggml-tiny.bin" | sha1sum -c -

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server.mjs asr.mjs captions.mjs qa.mjs video.html ./
COPY --from=whisper-build /src/whisper.cpp/build/bin/whisper-cli /usr/local/bin/whisper-cli
COPY --from=whisper-build /opt/studio-asr/ggml-tiny.bin /opt/studio-asr/ggml-tiny.bin
ENV NODE_ENV=production
ENV STUDIO_ASR_BIN=/usr/local/bin/whisper-cli
ENV STUDIO_ASR_MODEL=/opt/studio-asr/ggml-tiny.bin
USER node
EXPOSE 10000
CMD ["node","server.mjs"]
