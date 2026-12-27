# Services: reach the pods

`deployment.yaml` runs a web server in several pods. Complete the Service in `service.yaml`, so that other programs in the cluster can reach it at `http://web`.

- The Service is named `web` and has the type `ClusterIP`.
- It receives requests on port 80 and sends them to the port where the container listens. You can use the number of that port or its name.
- It chooses the pods of `deployment.yaml`, and not those of another application or of another `tier`.
- Do not change `deployment.yaml`.
