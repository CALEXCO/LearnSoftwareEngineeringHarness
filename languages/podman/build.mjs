// Checks the Containerfile and the Quadlet files. It does not build the image.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { containerfile, quadlet } from "./podman.mjs";

// The section that each type of file needs, and the key that it cannot work without
const QUADLET = { container: ["Container", "Image"], volume: ["Volume"], network: ["Network"], pod: ["Pod"], kube: ["Kube", "Yaml"], image: ["Image", "Image"], build: ["Build", "ImageTag"] };

function attempt(check) {
  try {
    check();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

const [tests] = process.argv.slice(2);
if (tests && spawnSync(process.execPath, ["--check", tests], { stdio: "inherit" }).status !== 0) { process.exitCode = 1; }

if (existsSync("Containerfile")) {
  attempt(() => {
    for (const { instructions } of containerfile()) {
      for (const { line, name, flags, sources = [] } of instructions) {
        const missing = flags.from ? undefined : sources.find((s) => !/[*?[$]|^\w+:\/\//.test(s) && !existsSync(s.replace(/^\/+/, "") || "."));
        if (missing) { throw new Error(`Containerfile:${line}: ${name} cannot find "${missing}"`); }
      }
    }
  });
}
for (const file of readdirSync(".")) {
  const [title, key] = QUADLET[file.split(".").at(-1)] ?? [];
  if (!title || !file.includes(".")) { continue; }
  attempt(() => {
    const section = quadlet(file)[title];
    if (!section && title !== "Volume" && title !== "Network") { throw new Error(`${file}: the [${title}] section is missing`); }
    if (key && !section[key]) { throw new Error(`${file}: ${key}= is missing in [${title}]`); }
  });
}
