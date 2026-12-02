import type { Processes } from "@domicile-desktop/sdk/desktop/processes";
import { z } from "zod";

const replies = z.tuple([z.string(), z.array(z.string())]).rest(z.unknown());

/** Fetch suggestions without cookies or browser profile credentials. */
export const suggestWebSearch =
  (processes: Pick<Processes, "run">) =>
  async (query: string): Promise<readonly string[]> => {
    const endpoint = new URL(
      "https://suggestqueries.google.com/complete/search",
    );
    endpoint.searchParams.set("client", "firefox");
    endpoint.searchParams.set("q", query);
    const result = await processes.run([
      "curl",
      "--disable",
      "--fail",
      "--silent",
      "--show-error",
      "--max-time",
      "1",
      "--max-filesize",
      "65536",
      endpoint.href,
    ]);
    return result.match({
      Err: (error) => {
        throw new Error(error.message);
      },
      Ok: ({ code, stdout }) => {
        if (code !== 0) {
          throw new Error(`Web suggestions failed (curl exit ${String(code)})`);
        }
        return replies.parse(JSON.parse(stdout))[1].slice(0, 20);
      },
    });
  };

/** Keep address-like inputs and shell search tags out of web suggestions. */
export const isWebSuggestionQuery = (query: string): boolean =>
  query.length >= 3 && query.length <= 160 && !/[!@.:/\\]/.test(query);
