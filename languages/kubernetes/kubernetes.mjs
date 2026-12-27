// Reads Kubernetes manifests with kubectl. It never connects to a cluster.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export function kubectl(args, input = "") {
  const { error, status, stdout, stderr } = spawnSync("kubectl", args, { input, encoding: "utf8" });
  if (error) { throw error; }
  return { ok: status === 0, stdout, stderr: stderr.trim() };
}

function run(args, input) {
  const { ok, stdout, stderr } = kubectl(args, input);
  if (!ok) { throw new Error(stderr); }
  return stdout;
}

export const hasKustomization = (folder) =>
  ["kustomization.yaml", "kustomization.yml", "Kustomization"].some((name) => existsSync(join(folder, name)));

/** The objects of a folder: what kustomize produces if it has a kustomization.yaml, or those in its YAML files. */
export function manifests(folder = ".") {
  // An empty patch changes nothing and prints the objects as JSON
  const read = (files, input) =>
    run(["patch", "--local", "--type=merge", "--patch={}", "--output=json", ...files.map((f) => `--filename=${f}`)], input)
      .split(/^(?=\{)/m).filter((text) => text.trim()).map((text) => JSON.parse(text));
  if (hasKustomization(folder)) { return read(["-"], run(["kustomize", folder])); }
  const files = readdirSync(folder).filter((name) => /\.ya?ml$/.test(name)).sort();
  return files.length > 0 ? read(files.map((name) => join(folder, name))) : [];
}

/** The object with that kind and name. The name is optional. Returns undefined if there is none. */
export const find = (objects, kind, name) =>
  objects.find((o) => o.kind === kind && (name === undefined || o.metadata?.name === name));

/** Whether the selector of a Service, or some matchLabels, choose something with those labels. */
export const selects = (selector, labels) =>
  Object.keys(selector ?? {}).length > 0 && Object.entries(selector).every(([key, value]) => labels?.[key] === value);
