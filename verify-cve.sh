#!/usr/bin/env bash
set -euo pipefail
IMAGE=reops-sporingsskript-testsider
PORT=3000

echo "== docker build =="
docker build --pull --no-cache -t "$IMAGE" .

echo "== docker run =="
docker run --rm -d -p "$PORT:$PORT" --name "$IMAGE" "$IMAGE"
sleep 5

echo "== curl =="
curl -sI "localhost:$PORT" || true

echo "== container logs =="
docker logs "$IMAGE" || true

docker stop "$IMAGE" >/dev/null

echo "== grype scan =="
grype "$IMAGE" -o table || true
