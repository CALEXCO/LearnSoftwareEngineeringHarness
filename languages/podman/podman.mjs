// Reads a Containerfile and Quadlet files. It does not build images or start containers.
import { readFileSync } from "node:fs";

const INSTRUCTIONS = new Set(["ADD", "ARG", "CMD", "COPY", "ENTRYPOINT", "ENV", "EXPOSE", "FROM", "HEALTHCHECK",
  "LABEL", "MAINTAINER", "ONBUILD", "RUN", "SHELL", "STOPSIGNAL", "USER", "VOLUME", "WORKDIR"]);

/** Splits by spaces, and removes the quotes. */
const words = (text) => (text.match(/(?:[^\s"'\\]|\\.|"(?:[^"\\]|\\.)*"|'[^']*')+/g) ?? [])
  .map((word) => word.replace(/"((?:[^"\\]|\\.)*)"|'([^']*)'|\\(.)/g, (_, a, b, c) => a?.replace(/\\(.)/g, "$1") ?? b ?? c));

/** Replaces $NAME, ${NAME} and ${NAME:-default}. */
const expand = (text, variables) => text.replace(/\\\$|\$(?:(\w+)|\{(\w+)(?::-([^}]*))?\})/g, (all, a, b, other) =>
  (all === "\\$" ? all : variables[a ?? b] || (other ?? "")));

/** The instructions of a Containerfile, in order: { line, name, flags, value, args }. */
function instructionsOf(text) {
  const lines = text.split(/\r?\n/);
  const instructions = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim() || lines[i].trim().startsWith("#")) { continue; }
    const line = i + 1;
    let whole = lines[i].trim();
    while (whole.endsWith("\\") && i + 1 < lines.length) {
      const next = lines[++i].trim();
      // Comments and empty lines do not end an instruction
      if (next && !next.startsWith("#")) { whole = `${whole.slice(0, -1).trimEnd()} ${next}`; }
      else { continue; }
    }
    whole = whole.replace(/\\$/, "").trim();
    const [, word, rest] = /^(\S+)\s*(.*)$/.exec(whole);
    const name = word.toUpperCase();
    if (!INSTRUCTIONS.has(name)) { throw new Error(`Containerfile:${line}: unknown instruction "${word}"`); }
    let value = rest;
    if (["RUN", "COPY", "ADD"].includes(name)) {
      for (const [, end] of rest.matchAll(/<<-?["']?(\w+)["']?/g)) {
        const body = [];
        while (++i < lines.length && lines[i].trim() !== end) { body.push(lines[i]); }
        if (i >= lines.length) { throw new Error(`Containerfile:${line}: "${end}" is missing at the end`); }
        value += `\n${body.join("\n")}`;
      }
    }
    const flags = {};
    for (let m; ["ADD", "COPY", "FROM", "HEALTHCHECK", "RUN"].includes(name) && (m = /^--([\w-]+)(?:=(\S+))?\s*/.exec(value));) {
      flags[m[1]] = m[2] ?? true;
      value = value.slice(m[0].length);
    }
    let args;
    try { args = value.startsWith("[") ? JSON.parse(value) : undefined; } catch { /* It is a normal command that starts with [ */ }
    instructions.push({ line, name, flags, value, args });
  }
  return instructions;
}

/**
 * Reads a Containerfile. Returns its stages, in order:
 *   { from, as, instructions, config }
 * config is what an image of that stage has, with what it receives from the earlier stages of this file:
 *   { env, labels, ports, volumes, user, workdir, entrypoint, cmd }
 * entrypoint and cmd are a list in the exec form, and a string in the shell form.
 */
export function containerfile(text = readFileSync("Containerfile", "utf8")) {
  const globals = {};
  const stages = [];
  let stage;
  let variables;
  for (const instruction of instructionsOf(text)) {
    const { line, name, value, args } = instruction;
    const wrong = (message) => new Error(`Containerfile:${line}: ${message}`);
    if (!value && !args) { throw wrong(`${name} needs a value`); }
    if (name === "FROM") {
      const [from, as, alias, ...more] = words(expand(value, globals));
      if (!from || more.length > 0 || (as && (as.toUpperCase() !== "AS" || !alias))) { throw wrong("write FROM image, or FROM image AS name"); }
      const base = stages.find((s) => s.as === from.toLowerCase());
      stage = {
        from, as: alias?.toLowerCase(), instructions: [],
        config: base ? structuredClone(base.config) : { env: {}, labels: {}, ports: [], volumes: [], user: undefined, workdir: "/", entrypoint: undefined, cmd: undefined },
      };
      stages.push(stage);
      variables = { ...stage.config.env };
      continue;
    }
    if (!stage) {
      if (name !== "ARG") { throw wrong(`${name} cannot go before FROM`); }
      const [, key, initial] = /^(\w+)(?:=(.*))?$/.exec(value) ?? [];
      globals[key] = words(initial ?? "")[0] ?? "";
      continue;
    }
    stage.instructions.push(instruction);
    const { config } = stage;
    const list = () => args ?? words(expand(value, variables));
    const pairs = () => (/^[^\s=]+\s/.test(value) ? [[value.split(/\s+/)[0], value.replace(/^\S+\s+/, "")]]
      : words(value).map((w) => [w.split("=")[0], w.slice(w.indexOf("=") + 1)])).map(([k, v]) => [k, expand(v, variables)]);
    if (name === "ARG") {
      for (const w of words(value)) {
        const [key] = w.split("=");
        variables[key] ??= w.includes("=") ? expand(w.slice(key.length + 1), variables) : globals[key] ?? "";
      }
    } else if (name === "ENV") {
      for (const [k, v] of pairs()) { config.env[k] = v; }
      Object.assign(variables, config.env);
    } else if (name === "LABEL") {
      for (const [k, v] of pairs()) { config.labels[k] = v; }
    } else if (name === "EXPOSE") {
      config.ports.push(...list().map((port) => port.replace(/\/tcp$/, "")));
    } else if (name === "VOLUME") {
      config.volumes.push(...list());
    } else if (name === "USER") {
      config.user = expand(value, variables);
    } else if (name === "WORKDIR") {
      const folder = words(expand(value, variables))[0];
      config.workdir = folder.startsWith("/") ? folder : `${config.workdir.replace(/\/$/, "")}/${folder}`;
    } else if (name === "ENTRYPOINT") {
      config.entrypoint = args ?? value;
      config.cmd = undefined; // The one that came from the base image no longer counts
    } else if (name === "CMD") {
      config.cmd = args ?? value;
    } else if (name === "COPY" || name === "ADD") {
      if (list().length < 2 && !value.includes("<<")) { throw wrong(`${name} needs a source and a destination`); }
      // Where the files come from: a stage of this file, another image, or the folder of the project
      const { from } = instruction.flags;
      instruction.sources = value.includes("<<") ? [] : list().slice(0, -1);
      instruction.destination = value.includes("<<") ? undefined : list().at(-1);
      if (/^\d+$/.test(from) && Number(from) >= stages.length - 1) { throw wrong(`there is no earlier stage ${from}`); }
      if (from !== undefined && from.toLowerCase() === stage.as) { throw wrong(`a stage cannot copy from itself`); }
    }
  }
  if (stages.length === 0) { throw new Error("Containerfile: there is no FROM"); }
  return stages;
}

/** Reads a Quadlet file, such as web.container: { Container: { Image: ["..."] } }. Every value is a list, because keys can be repeated. */
export function quadlet(file) {
  const sections = {};
  let section;
  const text = readFileSync(file, "utf8").replace(/\\\r?\n\s*/g, " ");
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || /^[#;]/.test(line)) { return; }
    const [, title] = /^\[([^\]]+)\]$/.exec(line) ?? [];
    if (title) { section = sections[title] ??= {}; return; }
    const at = line.indexOf("=");
    if (!section || at < 1) { throw new Error(`${file}:${i + 1}: write a [Section] first, and then Key=value`); }
    (section[line.slice(0, at).trim()] ??= []).push(line.slice(at + 1).trim());
  });
  return sections;
}
