import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

test("the model compiles with only ES2022 and its own sources", () => {
  const root = fileURLToPath(new URL("../src/model/", import.meta.url));
  const files = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter(name => name.endsWith(".ts"))
    .map(name => join(root, name));
  const program = ts.createProgram(files, {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    allowImportingTsExtensions: true,
    lib: ["lib.es2022.d.ts"],
    types: [],
    strict: true,
    noEmit: true,
  });

  for (const source of program.getSourceFiles()) {
    if (program.isSourceFileDefaultLibrary(source)) continue;
    const path = relative(root, resolve(source.fileName));
    assert.ok(!path.startsWith(".." + sep), "External model dependency: " + path);
  }
  const errors = ts.getPreEmitDiagnostics(program);
  assert.deepEqual(errors.map(error => ts.flattenDiagnosticMessageText(error.messageText, "\n")), []);
});
