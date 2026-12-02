import type { Browser } from "@domicile-desktop/sdk/desktop/browser";
import { useCallback, useSyncExternalStore } from "react";

export type AddressTab = {
  title: string;
  url: string;
  switchTo: () => void;
};

/** Offers ordinary tabs in the current window's profile and partition. */
export const useAddressTabs = (
  browser: Browser,
  id: string,
  switchTo: ((id: string) => void) | undefined,
): readonly AddressTab[] => {
  const subscribe = useCallback(
    (changed: () => void) =>
      switchTo === undefined ? () => undefined : browser.on("change", changed),
    [browser, switchTo],
  );
  const windows = useSyncExternalStore(subscribe, () =>
    switchTo === undefined ? undefined : browser.windows,
  );
  const current = windows?.find((window) => window.id === id);
  if (
    windows === undefined ||
    current === undefined ||
    switchTo === undefined
  ) {
    return [];
  } else {
    return windows
      .filter(
        (window) =>
          window.id !== id &&
          !window.isApp &&
          !window.isHidden &&
          window.popupWindow === undefined &&
          window.profile === current.profile &&
          window.partition === current.partition &&
          window.isPrivate === current.isPrivate,
      )
      .map(({ id, title, url }) => ({
        switchTo: () => {
          switchTo(id);
        },
        title,
        url,
      }));
  }
};
