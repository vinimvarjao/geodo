import { describe, expect, it } from "vitest";
import { topicFromUrl } from "../src/news/rank/url-topic.js";

describe("topicFromUrl", () => {
  it("maps portal sections to topics", () => {
    expect(topicFromUrl("https://www1.folha.uol.com.br/mercado/2026/12/x.shtml")).toBe("economy");
    expect(topicFromUrl("https://g1.globo.com/politica/noticia/2026/12/13/x.ghtml")).toBe("politics");
    expect(topicFromUrl("https://www1.folha.uol.com.br/colunas/painel/2026/12/x.shtml")).toBe("opinion");
    expect(topicFromUrl("https://www.theguardian.com/science/2026/dec/13/x")).toBe("science");
    expect(topicFromUrl("https://www1.folha.uol.com.br/equilibrioesaude/2026/12/x.shtml")).toBe("health");
  });
  it("returns null without a known section", () => {
    expect(topicFromUrl("https://g1.globo.com/sp/campinas-regiao/noticia/x.ghtml")).toBeNull();
    expect(topicFromUrl("not a url")).toBeNull();
  });
});
