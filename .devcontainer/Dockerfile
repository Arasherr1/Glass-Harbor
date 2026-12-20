FROM mcr.microsoft.com/devcontainers/base:ubuntu-22.04@sha256:81380e4c9c14e8a629ff39029639e4b7893e67400246fa7782a0fe7dc193a02a
USER root
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends git-lfs g++ python3 xz-utils \
    && rm -rf /var/lib/apt/lists/*
USER vscode
# Pin the installer and the SDK used by the standalone phone diagnostics.
ENV EMSDK=/home/vscode/emsdk
ENV PATH="/home/vscode/emsdk/upstream/emscripten:/home/vscode/emsdk/node/24.19.0_64bit/bin:${PATH}"
RUN git init -q "$EMSDK" && cd "$EMSDK" \
    && git fetch --depth 1 https://github.com/emscripten-core/emsdk.git 7f4280111b8477703938110161e480c85229f710 \
    && git checkout -q --detach FETCH_HEAD \
    && ./emsdk install 6.0.10 && ./emsdk activate 6.0.10 \
    && em++ --version && git lfs version && python3 --version
