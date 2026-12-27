# Stages: a safe final image

This `Containerfile` works, but the final image has the Go compiler and runs as root. Change it so that it has two stages.

The first stage:

- Is named `build` and starts from `docker.io/library/golang:1.24`.
- Compiles `main.go` to `/out/server`, with the `RUN` that is already there.

The final image:

- Starts from `docker.io/library/alpine:3.22`.
- Receives only `/out/server` from the first stage, as `/usr/local/bin/server`. It copies nothing else.
- Runs as the user `1000`.
- Declares port `8080`.
- Starts `/usr/local/bin/server` with `ENTRYPOINT`, in the exec form: a list, without a shell.

The tests read your file, but do not build the image. If you want to build it: `podman build -t server .`
