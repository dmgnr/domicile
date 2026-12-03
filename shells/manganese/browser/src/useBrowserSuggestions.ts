import type {
  BrowserSuggestion,
  BrowserSuggestionUpdate,
} from "@domicile-desktop/sdk/desktop/browser";
import { useEffect, useState } from "react";

export type Suggest = (
  query: string,
  update?: BrowserSuggestionUpdate,
) => Promise<readonly BrowserSuggestion[]>;

/** Ask the provider after a pause; filter the last reply while waiting. */
export const useBrowserSuggestions = (
  suggest: Suggest | undefined,
  query: string,
): readonly BrowserSuggestion[] | undefined => {
  const [reply, setReply] = useState<
    | { suggest: Suggest; query: string; rows: readonly BrowserSuggestion[] }
    | undefined
  >(undefined);
  useEffect(() => {
    if (suggest !== undefined && query !== "") {
      let current = true;
      const receive: BrowserSuggestionUpdate = (rows) => {
        if (current) {
          setReply({ query, rows, suggest });
        }
      };
      const timer = setTimeout(() => {
        suggest(query, receive)
          .then(receive)
          .catch((error: unknown) => {
            // biome-ignore lint/suspicious/noConsole: report provider failure; typed navigation stays available
            console.error("Address suggestions failed", error);
          });
      }, 120);
      return () => {
        current = false;
        clearTimeout(timer);
      };
    } else {
      return undefined;
    }
  }, [suggest, query]);
  if (query === "" || reply === undefined || reply.suggest !== suggest) {
    return undefined;
  }
  if (reply.query === query) {
    return reply.rows;
  }
  const matches = reply.rows
    .filter(({ label, description, search, url }) =>
      fuzzyMatches(query, search ? label : `${label} ${description} ${url}`),
    )
    .map((row) => ({ ...row, defaultMatch: false, inlineCompletion: "" }));
  return matches.length === 0 ? undefined : matches;
};

/** Let a query omit letters without matching them out of order. */
const fuzzyMatches = (query: string, text: string): boolean => {
  const candidate = text.toLowerCase();
  let start = 0;
  for (const letter of query.toLowerCase().replace(/\s+/g, "")) {
    const found = candidate.indexOf(letter, start);
    if (found === -1) {
      return false;
    }
    start = found + 1;
  }
  return true;
};
