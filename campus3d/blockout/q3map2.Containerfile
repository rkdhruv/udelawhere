# q3map2, for compiling the blockout's Quake 3 map, at the netradiant-custom commit that Shake
# Mod pins (shake-mod proto/kz-csgo/mapconv/Containerfile). Shake Mod's image is amd64 only;
# this one builds natively on arm64 (the laptop) or amd64 (mustang).
#   podman build -t udcampus-q3map2 -f q3map2.Containerfile .
FROM docker.io/library/ubuntu:24.04
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      ca-certificates g++ g++-14 make git pkg-config libxml2-dev libpng-dev libjpeg-dev \
      zlib1g-dev libglib2.0-dev \
 && rm -rf /var/lib/apt/lists/*
# GCC 14, as Shake Mod found GCC 13 rejects q3map2.h line 340
ARG NRC_COMMIT=8216133984031afaa9a857b56ea66dd9c3d54b26
RUN git init -q /nrc && cd /nrc \
 && git fetch -q --depth 1 https://github.com/Garux/netradiant-custom "$NRC_COMMIT" \
 && git checkout -q FETCH_HEAD \
 && test "$(git rev-parse HEAD)" = "$NRC_COMMIT" \
 && make CC=gcc-14 CXX=g++-14 BUILD=release ASSIMP_INTERNAL=yes DEPENDENCIES_CHECK=off \
      binaries-q3map2 -j"$(nproc)" > /nrc/make.log 2>&1 \
 || { tail -n 50 /nrc/make.log; exit 1; }
ENV PATH=/nrc/install:/usr/bin:/bin LD_LIBRARY_PATH=/nrc/install
WORKDIR /work
