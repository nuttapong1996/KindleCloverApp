#!/bin/sh
# Run on the Mac from a clean, tested release checkout.
set -eu

cd "$(git rev-parse --show-toplevel)"
test -z "$(git status --porcelain)" || {
  echo 'Commit or stash changes before preparing a release.' >&2
  exit 1
}
release=$(git rev-parse HEAD)
release_root="$HOME/Dev/kindle-releases"
out="$release_root/$release"
mkdir -p "$release_root"
test ! -e "$out" || {
  echo "Release directory already exists: $out" >&2
  exit 1
}
stage=$(mktemp -d "$release_root/.prepare-$release.XXXXXX")
trap 'rm -rf "$stage"' EXIT
trap 'exit 1' HUP INT TERM

docker buildx build --platform linux/amd64 --load \
  -f docker/Dockerfile --target migration \
  -t "kindle-clover-migration:$release" .
docker buildx build --platform linux/amd64 --load \
  -f docker/Dockerfile --target app --build-arg APP=farm \
  -t "kindle-clover-farm:$release" .
docker buildx build --platform linux/amd64 --load \
  -f docker/Dockerfile --target app --build-arg APP=pos \
  -t "kindle-clover-pos:$release" .
docker pull --platform linux/amd64 postgres:17-alpine
docker image tag postgres:17-alpine "kindle-clover-postgres:$release"

for image in migration farm pos postgres; do
  test "$(docker image inspect --platform linux/amd64 \
    --format '{{.Os}}/{{.Architecture}}' "kindle-clover-$image:$release")" = linux/amd64
done

# Resolve anchors and preserve environment placeholders. The resulting JSON
# document is valid Compose YAML and uses paths on the Docker host.
docker compose --env-file /dev/null -p kindle-clover-prod \
  --profile '*' -f compose.deploy.yaml config \
  --no-interpolate --no-env-resolution --no-path-resolution --format json > "$stage/source.json"
python3 - "$stage" "$release" <<'PY'
import json
import pathlib
import sys

stage = pathlib.Path(sys.argv[1])
release = sys.argv[2]
compose = json.loads((stage / "source.json").read_text())
compose.pop("x-production-app", None)
for service in compose["services"].values():
    service.pop("build", None)
    image = service["image"]
    if image == "postgres:17-alpine":
        image = "kindle-clover-postgres:prod"
    if not image.startswith("kindle-clover-") or not image.endswith(":prod"):
        raise ValueError(f"Unexpected release image: {image}")
    service["image"] = image.removesuffix(":prod") + ":" + release
    service["pull_policy"] = "never"
    for index, mount in enumerate(service.get("volumes", [])):
        # Compose resolves the source as a named volume or a host path at deploy time.
        if mount["source"] == "${POSTGRES_DATA_SOURCE:-postgres_data}":
            service["volumes"][index] = f'{mount["source"]}:{mount["target"]}'
        elif mount.get("type") == "bind" and mount["source"].startswith("./docker/"):
            mount["source"] = (
                "${RELEASE_ROOT:?Set RELEASE_ROOT}/" + release + "/" + mount["source"][2:]
            )
            mount["bind"]["create_host_path"] = False
for network in compose["networks"].values():
    if not network.get("external"):
        network.pop("name", None)
for volume in compose["volumes"].values():
    volume.pop("name", None)

(stage / "compose.release.yaml").write_text(
    json.dumps(compose, indent=2) + "\n"
)
(stage / "source.json").unlink()
PY

mkdir "$stage/docker"
cp docker/init-production.sh "$stage/docker/"
cp .env.deploy.example "$stage/.env.deploy.example"
printf '\nRELEASE_ROOT=/volume1/docker/kindle-releases\n' >> "$stage/.env.deploy.example"
printf '%s\n' "$release" > "$stage/release-sha.txt"
docker image save --platform linux/amd64 -o "$stage/kindle-clover-amd64.tar" \
  "kindle-clover-migration:$release" "kindle-clover-farm:$release" \
  "kindle-clover-pos:$release" "kindle-clover-postgres:$release"
(
  cd "$stage"
  shasum -a 256 kindle-clover-amd64.tar compose.release.yaml release-sha.txt \
    .env.deploy.example docker/*.sh > SHA256SUMS
)
mv "$stage" "$out"
printf 'Release bundle: %s\n' "$out"
