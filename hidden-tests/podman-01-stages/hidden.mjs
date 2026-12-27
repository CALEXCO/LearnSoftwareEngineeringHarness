import { check, end, expect, fail } from "./harness.mjs";
import { containerfile } from "./podman.mjs";

const stages = containerfile();
const final = stages.at(-1);
const program = "/usr/local/bin/server";

function twoStages() {
  if (stages.length !== 2) { fail(`expected 2 stages, got ${stages.length}`); }
}

check("compiles in a stage named build", () => {
  twoStages();
  expect("the name of the first stage", "build", stages[0].as);
  expect("the image of the first stage", "docker.io/library/golang:1.24", stages[0].from);
  if (!stages[0].instructions.some((i) => i.name === "RUN" && i.value.includes("/out/server"))) { fail("no RUN of the first stage creates /out/server"); }
});
check("the final image does not have the compiler", () => {
  expect("the image of the final stage", "docker.io/library/alpine:3.22", final.from);
});
check("receives only the program from the first stage", () => {
  twoStages();
  const copies = final.instructions.filter((i) => i.name === "COPY" || i.name === "ADD");
  if (copies.length !== 1) { fail(`expected one COPY in the final stage, got ${copies.length}`); }
  const [{ flags, sources, destination }] = copies;
  if (!["build", "0"].includes(String(flags.from).toLowerCase())) { fail("the COPY of the final stage does not take the files from the stage build"); }
  expect("what the final stage copies", ["/out/server"], sources);
  const base = destination.startsWith("/") ? destination : `${final.config.workdir.replace(/\/$/, "")}/${destination.replace(/^\.\/?/, "")}`;
  if (base !== program && base.replace(/\/?$/, "/server") !== program) { fail(`expected the program in ${program}, got the destination ${destination}`); }
});
check("does not run as root", () => {
  expect("USER in the final image", "1000", final.config.user?.split(":")[0]);
});
check("declares its port", () => {
  expect("EXPOSE in the final image", ["8080"], final.config.ports);
});
check("starts the program without a shell", () => {
  expect("ENTRYPOINT in the final image", [program], final.config.entrypoint);
});
end();
