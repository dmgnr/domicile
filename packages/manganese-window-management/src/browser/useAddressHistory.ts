import type {
  Browser,
  BrowserWindow,
} from "@domicile-desktop/sdk/desktop/browser";
import { createContext, useContext, useEffect, useState } from "react";
import { z } from "zod";

const KEY = "omnibox-history:v1";
const MAX_VISITS = 500;
const visitSchema = z.object({
  partition: z.string(),
  profile: z.string(),
  title: z.string(),
  url: z.string().regex(/^https?:\/\//i),
});
const historySchema = z.array(visitSchema).max(MAX_VISITS);
type Visit = z.infer<typeof visitSchema>;

export const AddressHistory = createContext<readonly Visit[]>([]);

/** Collect regular web visits reported by the stock engine. */
export const useCollectAddressHistory = (
  browser: Browser,
): readonly Visit[] => {
  const [visits, setVisits] = useState(() => {
    const saved = globalThis.localStorage.getItem(KEY);
    return saved === null ? [] : historySchema.parse(JSON.parse(saved));
  });

  useEffect(() => {
    let previous = new Map<string, Visit>();
    const collect = () => {
      const current = new Map<string, Visit>();
      const changed = (browser.windows ?? []).flatMap((window) => {
        const visit = publicVisit(window);
        if (visit === undefined) {
          return [];
        }
        current.set(window.id, visit);
        const prior = previous.get(window.id);
        return prior !== undefined &&
          samePage(prior, visit) &&
          prior.title === visit.title
          ? []
          : [visit];
      });
      previous = current;
      if (changed.length > 0) {
        setVisits((past) =>
          changed.reduce(
            (history, visit) =>
              [
                visit,
                ...history.filter((page) => !samePage(page, visit)),
              ].slice(0, MAX_VISITS),
            past,
          ),
        );
      }
    };
    const stop = browser.on("change", collect);
    collect();
    return stop;
  }, [browser]);

  useEffect(() => {
    globalThis.localStorage.setItem(KEY, JSON.stringify(visits));
  }, [visits]);

  return visits;
};

/** Read only the current tab's history; private tabs cannot read it. */
export const useAddressHistory = (
  window: BrowserWindow | undefined,
): readonly Visit[] => {
  const visits = useContext(AddressHistory);
  return window === undefined || window.isPrivate
    ? []
    : visits.filter((page) => sameScope(page, window));
};

const publicVisit = (window: BrowserWindow): Visit | undefined =>
  window.isPrivate || window.isApp || window.popupWindow !== undefined
    ? undefined
    : visitSchema.safeParse(window).data;

const sameScope = (
  left: Pick<Visit, "profile" | "partition">,
  right: Pick<BrowserWindow, "profile" | "partition">,
): boolean =>
  left.profile === right.profile && left.partition === right.partition;

const samePage = (left: Visit, right: Visit): boolean =>
  sameScope(left, right) && left.url === right.url;
