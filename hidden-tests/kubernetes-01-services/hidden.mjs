import { check, end, expect, fail } from "./harness.mjs";
import { find, manifests, selects } from "./kubernetes.mjs";

function service() {
  const found = find(manifests(), "Service", "web");
  if (!found) { fail("there is no Service named web"); }
  return found.spec ?? {};
}
const pod = { app: "shop", tier: "web" };

check("chooses the pods of the web", () => {
  const { selector } = service();
  if (!selects(selector, pod)) { fail(`the selector ${JSON.stringify(selector)} does not choose pods with the labels ${JSON.stringify(pod)}`); }
});
check("does not choose the pods of another tier or application", () => {
  const { selector } = service();
  if (!selector) { fail("Service/web has no selector"); }
  for (const other of [{ app: "shop", tier: "database" }, { app: "blog", tier: "web" }]) {
    if (selects(selector, other)) { fail(`the selector ${JSON.stringify(selector)} also chooses pods with the labels ${JSON.stringify(other)}`); }
  }
});
check("receives requests on port 80", () => {
  expect("the port of Service/web", [80], (service().ports ?? []).map((p) => p.port));
});
check("sends them to the port of the container", () => {
  // Without targetPort, it is the same number as port
  const target = service().ports?.map((p) => p.targetPort ?? p.port)[0];
  if (target !== 8080 && target !== "http") { fail(`the Service sends requests to ${target}, but the container listens on 8080, named http`); }
});
check("is reachable only inside the cluster", () => {
  if (!service().ports) { fail("Service/web has no ports"); }
  expect("the type of Service/web", "ClusterIP", service().type ?? "ClusterIP");
});
check("does not change the Deployment", () => {
  const { spec } = find(manifests(), "Deployment", "web") ?? {};
  expect("the labels of the pods", pod, spec?.template.metadata.labels);
  expect("the port of the container", 8080, spec?.template.spec.containers[0].ports[0].containerPort);
});
end();
