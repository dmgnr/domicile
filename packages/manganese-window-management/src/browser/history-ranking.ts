import { z } from "zod";

type Visit = { title: string; url: string };
const MAX_PICKS = 200;
const picksSchema = z
  .array(
    z.object({
      count: z.number().int().positive(),
      query: z.string(),
      url: z.string(),
    }),
  )
  .max(MAX_PICKS);

/** Keeps one row per address and sorts it by picks, then by recency. */
export const rankedHistory = (
  visits: readonly Visit[],
  scope: string | undefined,
  query: string,
) => {
  const normalized = normalizedQuery(query);
  const picks =
    scope === undefined || normalized === ""
      ? []
      : readPicks(scope).filter((pick) => pick.query === normalized);
  const scores = new Map(picks.map(({ url, count }) => [url, count]));
  const unique = new Map<string, Visit>();
  for (const visit of visits) {
    if (!unique.has(visit.url)) {
      unique.set(visit.url, visit);
    }
  }
  return [...unique.values()]
    .map((visit) => ({ score: scores.get(visit.url) ?? 0, visit }))
    .sort((a, b) => b.score - a.score);
};

/** Remembers a selected history result, not the searches someone only typed. */
export const rememberHistoryPick = (
  scope: string | undefined,
  query: string,
  url: string,
): void => {
  const normalized = normalizedQuery(query);
  if (scope !== undefined && normalized !== "" && normalized.length <= 160) {
    const picks = readPicks(scope);
    const index = picks.findIndex(
      (pick) => pick.query === normalized && pick.url === url,
    );
    const count = index === -1 ? 1 : (picks[index]?.count ?? 0) + 1;
    const updated = [
      { count, query: normalized, url },
      ...picks.filter((_, at) => at !== index),
    ];
    globalThis.localStorage.setItem(
      keyOf(scope),
      JSON.stringify(updated.slice(0, MAX_PICKS)),
    );
  }
};

const normalizedQuery = (query: string): string =>
  query.trim().toLowerCase().replace(/\s+/g, " ");

const keyOf = (scope: string): string => `omnibox-history-picks:v1:${scope}`;

const readPicks = (scope: string) => {
  const saved = globalThis.localStorage.getItem(keyOf(scope));
  return saved === null ? [] : picksSchema.parse(JSON.parse(saved));
};
