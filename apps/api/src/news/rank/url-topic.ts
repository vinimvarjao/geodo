import type { NewsTopic } from "@geodo/client";

/**
 * Section hints in article URLs (e.g. /mercado/, /politica/, /science/). Portals encode the
 * editorial section in the path, which is a far stronger topic signal than zero-shot
 * similarity on a short title. Returns null when no segment matches.
 */
const SECTION_TOPICS: [RegExp, NewsTopic][] = [
  [/^(poder|politica|politics|republica|brasilia|eleicoes|elections|governo)$/, "politics"],
  [/^(economia|economy|mercado|markets|financas|finance|dinheiro|money|invest\w*)$/, "economy"],
  [/^(negocios|business|empresas|companies|carreira\w*|empreend\w*)$/, "business"],
  [/^(mundo|world|internacional|international|global)$/, "world"],
  [/^(ciencia|science|espaco|space)$/, "science"],
  [/^(tec|tecnologia|technology|tech|ia|ai|inovacao|games)$/, "technology"],
  [/^(saude|health|equilibrio|equilibrioesaude|bem-estar|wellness|medicina)$/, "health"],
  [/^(ilustrada|cultura|culture|arts?|cinema|musica|music|livros|books|celebridades|entretenimento|pop|tv)$/, "culture"],
  [/^(esporte|esportes|sport|sports|futebol|football)$/, "sports"],
  [/^(educacao|education|vestibular|enem)$/, "education"],
  [/^(ambiente|meio-ambiente|environment|clima|climate|sustentabilidade)$/, "environment"],
  [/^(opiniao|opinion|colunas|columns|colunistas|editorial|commentisfree|ideias)$/, "opinion"],
];

export function topicFromUrl(url: string): NewsTopic | null {
  let segments: string[];
  try {
    segments = new URL(url).pathname.toLowerCase().split("/").filter(Boolean).slice(0, 3);
  } catch {
    return null;
  }
  for (const seg of segments) {
    for (const [re, topic] of SECTION_TOPICS) if (re.test(seg)) return topic;
  }
  return null;
}
