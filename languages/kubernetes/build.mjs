// Checks that the manifests can be read and that their fields have the right types, without a cluster.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname } from "node:path";
import { hasKustomization, kubectl, manifests } from "./kubernetes.mjs";

function problem(text) {
  console.error(text);
  process.exitCode = 1;
}

const [tests] = process.argv.slice(2);
if (tests && spawnSync(process.execPath, ["--check", tests], { stdio: "inherit" }).status !== 0) { process.exitCode = 1; }

// The files of any other folder count only if a kustomization uses them
const folders = new Set([".", ...readdirSync(".", { recursive: true }).map((file) => dirname(file)).filter(hasKustomization)]);
for (const folder of folders) {
  try {
    for (const object of manifests(folder)) {
      const { stderr } = kubectl(["set", "selector", "--local", "--filename=-", "a=b"], JSON.stringify(object));
      // It only knows how to change a Service, but first it reads any object with its types
      const wrong = /unable to decode "[^"]*": ([^\n\]]*)/.exec(stderr) ?? /(no kind .*)/.exec(stderr);
      if (wrong) { problem(`${object.kind} "${object.metadata?.name}": ${wrong[1].replace(/ in scheme .*/, "")}`); }
    }
  } catch (error) {
    problem(error.message);
  }
}
