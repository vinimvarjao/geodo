import { DOCS, PRIVACY, loadDoc } from "../lib/docs";
import { abs, path } from "../lib/site";

export async function GET() {
  const parts: string[] = ["# Geodo: full documentation\n\nGeodo is a free, open-source reading companion (GPL-3.0-or-later). Site: https://geodo.forjacorp.com. Below is every documentation page, in English and then Portuguese (Brazil).\n"];
  for (const l of ["en", "pt-br"] as const) {
    parts.push(`\n\n---\n\n# ${l === "en" ? "ENGLISH" : "PORTUGUÊS (BRASIL)"}`);
    for (const d of [...DOCS.map((x) => ({ file: x.file, rest: `docs/${x.slug}` })), { file: PRIVACY.file, rest: "privacy" }]) {
      parts.push(`\n\n<!-- ${abs(path(l, d.rest))} -->\n\n${(await loadDoc(d.file, l)).raw.trim()}`);
    }
  }
  return new Response(parts.join("\n") + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
