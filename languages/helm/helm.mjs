// Renders a Helm chart with helm. It never connects to a cluster.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Runs helm. Throws an error with its message if it fails. */
export function helm(...args) {
  const { error, status, stdout, stderr } = spawnSync("helm", args, { encoding: "utf8" });
  if (error) { throw error; }
  // "helm lint" explains the problem in stdout
  if (status !== 0) { throw new Error(`${stdout}\n${stderr}`.trim()); }
  return stdout;
}

// A chart that turns YAML into JSON, so that nothing else has to be installed
const TO_JSON = `apiVersion: v1
kind: List
items:
{{- range regexSplit "(?m)^---.*$" (.Files.Get "input.yaml") -1 }}
{{- with fromYaml . }}
  - {{ toJson . | b64enc }}
{{- end }}
{{- end }}
`;

function toObjects(yaml) {
  const folder = mkdtempSync(join(tmpdir(), "to-json-"));
  try {
    mkdirSync(join(folder, "templates"));
    writeFileSync(join(folder, "Chart.yaml"), "apiVersion: v2\nname: to-json\nversion: 0.1.0\n");
    writeFileSync(join(folder, "templates", "list.yaml"), TO_JSON);
    writeFileSync(join(folder, "input.yaml"), yaml);
    return [...helm("template", folder).matchAll(/^ {2}- (\S+)$/gm)]
      .map(([, text]) => JSON.parse(Buffer.from(text, "base64").toString("utf8")));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The objects that the chart creates with those values. Throws an error if it cannot be rendered. */
export function render(values = {}, { release = "demo", namespace = "default", chart = "chart" } = {}) {
  return toObjects(helm("template", release, chart, `--namespace=${namespace}`, `--set-json=${JSON.stringify(values)}`));
}

/** The object with that kind and name. The name is optional. Returns undefined if there is none. */
export const find = (objects, kind, name) =>
  objects.find((o) => o.kind === kind && (name === undefined || o.metadata?.name === name));
