import { spawnedHost } from "@domicile-desktop/app-history/host";
import type { Processes } from "@domicile-desktop/sdk/desktop/processes";

const hosts = new WeakMap<Processes, ReturnType<typeof spawnedHost>>();

/** Read the shell profile's history through the stock History app protocol. */
export const stockHistory = (processes: Processes) => {
  const host =
    hosts.get(processes) ??
    spawnedHost(() => processes.spawn(["domicile-app-host"], { stdin: true }));
  hosts.set(processes, host);
  return async (query: string) =>
    (
      await host.history({
        endTime: Date.now(),
        maxResults: 24,
        text: query,
      })
    ).filter(({ url }) => /^https?:\/\//i.test(url));
};
