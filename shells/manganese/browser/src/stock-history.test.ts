import { expect, test } from "bun:test";
import type { Processes } from "@domicile-desktop/sdk/desktop/processes";
import { stockHistory } from "./stock-history";

test("starts the stock History host through desktop processes", async () => {
  const spawns: { argv: readonly string[]; stdin: boolean | undefined }[] = [];
  const processes: Processes = {
    launch: () => {},
    run: async () => {
      throw new Error("unused");
    },
    spawn: async (argv, options) => {
      spawns.push({ argv, stdin: options?.stdin });
      throw new Error("host unavailable");
    },
  };

  await expect(stockHistory(processes)("query")).rejects.toThrow(
    "host unavailable",
  );
  expect(spawns).toEqual([{ argv: ["domicile-app-host"], stdin: true }]);
});
