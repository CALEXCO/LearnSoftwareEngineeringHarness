// Checks the chart and its templates, without a cluster.
import { spawnSync } from "node:child_process";
import { helm } from "./helm.mjs";

const [tests] = process.argv.slice(2);
if (tests && spawnSync(process.execPath, ["--check", tests], { stdio: "inherit" }).status !== 0) { process.exitCode = 1; }
try {
  helm("lint", "--quiet", "chart");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
