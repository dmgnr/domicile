import type { Bookmark } from "@domicile-desktop/system-apps/bookmark";
import { createContext } from "react";

/** Bookmarks configured by the shell. */
export const AddressBookmarks = createContext<readonly Bookmark[]>([]);

export type SiteSearch = { keyword: string; url: string };

/** Configured search shortcuts, in addition to the built-in Nix package search. */
export const AddressSiteSearches = createContext<readonly SiteSearch[]>([]);
