import type { Bookmark } from "@domicile-desktop/system-apps/bookmark";
import { createContext } from "react";

/** Bookmarks configured by the shell. */
export const AddressBookmarks = createContext<readonly Bookmark[]>([]);
