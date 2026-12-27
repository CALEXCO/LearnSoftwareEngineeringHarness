# Values: configure a deployment

The template `chart/templates/deployment.yaml` always creates the same Deployment. Change it so that it can be configured with these values, which are already in `chart/values.yaml`:

| Value | What it changes | Default |
|---|---|---|
| `replicas` | `spec.replicas` | `2` |
| `image.repository` | The image, before `:` | `docker.io/library/nginx` |
| `image.tag` | The image, after `:` | Empty: use `appVersion` of `Chart.yaml` |

- The Deployment is named `<release>-web`. With `helm install shop ./chart`, it is `shop-web`.
- `replicas: 0` is valid, and creates no copies.
- Change only the template.

See your result with `helm template shop ./chart --set replicas=5`.
