import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const files = ["index.html", "preview/index.html"];
let failed = false;

for (const file of files) {
  const html = readFileSync(file, "utf8");
  const scripts = [...html.matchAll(/<script\s+type=["']module["']\s*>([\s\S]*?)<\/script>/gi)];
  if (!scripts.length) {
    console.error(file + ": no inline module script found");
    failed = true;
    continue;
  }
  for (let i = 0; i < scripts.length; i++) {
    const result = spawnSync(process.execPath, ["--input-type=module", "--check"], {
      input: scripts[i][1],
      encoding: "utf8"
    });
    if (result.status !== 0) {
      console.error(file + " inline module " + (i + 1) + " failed syntax check:\n" + result.stderr);
      failed = true;
    }
  }
  if (!failed) console.log(file + ": inline module syntax OK");
}
if (failed) process.exit(1);
