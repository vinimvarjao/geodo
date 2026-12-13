import type { ptBR } from "./locales/pt-BR";

type Widen<T> = { -readonly [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };

export type Dictionary = Widen<typeof ptBR>;
