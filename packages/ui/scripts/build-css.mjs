import { readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { compile, optimize, Polyfills } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";

const input = fileURLToPath(new URL("../src/styles.css", import.meta.url));
const output = fileURLToPath(new URL("../src/styles.generated.css", import.meta.url));
const compiler = await compile(await readFile(input, "utf8"), {
  from: input,
  base: dirname(input),
  shouldRewriteUrls: true,
  onDependency: () => {},
  polyfills: Polyfills.All,
});
const scanner = new Scanner({ sources: compiler.sources });
const css = optimize(compiler.build(scanner.scan()), { minify: true }).code;
const temporary = `${output}.${randomUUID()}.tmp`;
await writeFile(temporary, css);
await rename(temporary, output);
