import { check, end, expect } from "./harness.mjs";
import { find, render } from "./helm.mjs";

const deployment = (values, options) => find(render(values, options), "Deployment");
const image = (values) => deployment(values)?.spec?.template?.spec?.containers?.[0]?.image;

check("uses the default values", () => {
  expect("without values, Deployment spec.replicas", 2, deployment()?.spec?.replicas);
});
check("uses the number of replicas from the values", () => {
  expect("with replicas=5, Deployment spec.replicas", 5, deployment({ replicas: 5 })?.spec?.replicas);
});
check("accepts zero replicas", () => {
  expect("with replicas=0, Deployment spec.replicas", 0, deployment({ replicas: 0 })?.spec?.replicas);
});
check("uses the image and the tag from the values", () => {
  expect("with image.repository=quay.io/shop/web and image.tag=2.0, the image", "quay.io/shop/web:2.0",
    image({ image: { repository: "quay.io/shop/web", tag: "2.0" } }));
});
check("uses the version of the application when there is no tag", () => {
  expect("without image.tag, the image", "docker.io/library/nginx:1.29", image());
});
check("the name starts with the release", () => {
  expect("with the release shop, the name of the Deployment", "shop-web", deployment({}, { release: "shop" })?.metadata?.name);
});
end();
