// Gives the app a new version number whenever any app file changes, so installed copies update themselves.
import {readFileSync, writeFileSync} from "node:fs"; import {createHash} from "node:crypto";
const S = new URL("../site/", import.meta.url), p = new URL("sw.js", S), sw = readFileSync(p, "utf8");
const h = createHash("sha256").update(sw.replace(/fm-playbook-[0-9a-f]{12}/, ""));
for (const f of JSON.parse(sw.match(/const FILES = (\[.*?\]);/s)[1])) if (f !== "./") h.update(readFileSync(new URL(f, S)));
writeFileSync(p, sw.replace(/fm-playbook-[0-9a-f]{12}/, "fm-playbook-" + h.digest("hex").slice(0, 12)));
