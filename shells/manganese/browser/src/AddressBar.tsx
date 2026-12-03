import { AnimatedCaretIcon } from "@domicile-desktop/sdk-component-library/AnimatedCaretIcon";
import { AnimatedMinusIcon } from "@domicile-desktop/sdk-component-library/AnimatedMinusIcon";
import { AnimatedPlusIcon } from "@domicile-desktop/sdk-component-library/AnimatedPlusIcon";
import { AnimatedReloadIcon } from "@domicile-desktop/sdk-component-library/AnimatedReloadIcon";
import type { Suggestion } from "@domicile-desktop/sdk-component-library/Autocomplete";
import { Autocomplete } from "@domicile-desktop/sdk-component-library/Autocomplete";
import { Button } from "@domicile-desktop/sdk-component-library/Button";
import { Loading } from "@domicile-desktop/sdk-component-library/Loading";
import {
  AddressSuggestion,
  AddressSuggestionKind,
  addressSuggestions,
} from "@domicile-desktop/manganese-address/address-suggestions";
import type { ConnectionSafety } from "@domicile-desktop/manganese-address/connection-safety";
import { googleUrl } from "@domicile-desktop/manganese-address/search";
import {
  TypedAddressKind,
  typedAddress,
} from "@domicile-desktop/manganese-address/typed-address";
import type { SitePermission } from "@domicile-desktop/manganese-page-requests/site-permissions";
import type { PermissionRequest } from "@domicile-desktop/manganese-page-requests/usePermissionRequest";
import type {
  WebViewAdBlocking,
  WebViewPermission,
  WebViewPermissionSetting,
  WebViewPrivacyProtection,
} from "@domicile-desktop/sdk/webview-element";
import { findBookmarks } from "@domicile-desktop/system-apps/bookmark";
import { AppWindowIcon } from "@phosphor-icons/react/dist/ssr/AppWindow";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ClockCounterClockwise";
import { DetectiveIcon } from "@phosphor-icons/react/dist/ssr/Detective";
import { GlobeSimpleIcon } from "@phosphor-icons/react/dist/ssr/GlobeSimple";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import type { CSSProperties, FormEvent, Ref } from "react";
import { useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { css } from "../styled-system/css";
import { hstack } from "../styled-system/patterns";
import type { BlankAddressTab } from "./address-apps";
import { useAddressApps } from "./address-apps";
import { AddressBookmarks, AddressSiteSearches } from "./address-bookmarks";
import { ConnectionIndicator } from "./ConnectionIndicator";
import { HistoryButton } from "./HistoryButton";
import { rankedHistory, rememberHistoryPick } from "./history-ranking";
import type { MediaDeviceChoice } from "./media-devices";
import { ProfileMenu } from "./ProfileMenu";
import type { PageHistoryChoice } from "./page-history";
import { SitePermissions } from "./SitePermissions";
import type { ShieldScope } from "./SiteShield";
import { SiteShield } from "./SiteShield";
import type { SitePrivacy } from "./useSitePrivacy";
import { BlockedPopups } from "./BlockedPopups";
import type { AddressTab } from "./useAddressTabs";
import type { Suggest } from "./useBrowserSuggestions";
import { useBrowserSuggestions } from "./useBrowserSuggestions";
import { isWebSuggestionQuery } from "./web-search-suggestions";
import {
  isFullyZoomedIn,
  isFullyZoomedOut,
  isUnzoomed,
  zoomPercent,
} from "./zoom-steps";

/** What the profile button shows and does; see {@link ProfileMenu}. */
export type ProfileChoice = Omit<Parameters<typeof ProfileMenu>[0], "url">;

type Props = {
  /**
   * The address shown while the user is not typing: the current page, or the
   * pending one.
   *
   * Must come from the same report as `security` (see `useShownPage`), or the
   * lock could describe a different page, which enables address-bar spoofing.
   */
  address: string;
  suggest?: Suggest | undefined;
  suggestSearch?: ((query: string) => Promise<readonly string[]>) | undefined;
  tabs?: readonly AddressTab[] | undefined;
  addressRef?: Ref<HTMLInputElement> | undefined;
  blankTab?: BlankAddressTab | undefined;
  bookmarkProfile?: string | undefined;
  /** Profile and partition for local history picks. */
  historyScope?: string | undefined;
  launching?: boolean | undefined;
  opening?: boolean | undefined;
  suggestHistory?:
    | ((query: string) => Promise<readonly { title: string; url: string }[]>)
    | undefined;
  canGoBack: boolean;
  canGoForward: boolean;
  /**
   * The page's history, for Back's and Forward's menus, or nothing from an
   * engine without history entries.
   */
  history: PageHistoryChoice | undefined;
  /** Keeps the zoom controls at 100%, while the zoom popup hangs from them. */
  holdZoom: boolean;
  /**
   * The cameras and microphones the site permissions panel picks from, or
   * nothing from an engine without them.
   */
  mediaDevices?: MediaDeviceChoice | undefined;
  /** Whether the window is private, which the bar says in its own color. */
  isPrivate: boolean;
  privacy?: SitePrivacy | undefined;
  /**
   * The page's browser profile and the others, for the profile button; or
   * nothing while the engine has not listed them, when a private page is
   * labeled Private instead.
   */
  profile?: ProfileChoice | undefined;
  /** How far the page has loaded, from 0 to 1. Shown only while `loading`. */
  loadProgress: number;
  /** Whether a page is loading, which turns Reload into Stop. */
  loading: boolean;
  onBack: () => void;
  /** Goes back in a new window, for a middle click on Back. */
  onBackInNewWindow: () => void;
  onForward: () => void;
  /** Goes forward in a new window, for a middle click on Forward. */
  onForwardInNewWindow: () => void;
  /** Loads `url`, already resolved from what was typed. */
  onNavigate: (url: string) => void;
  onOpenBlockedPopup: (id: number) => void;
  onOpenPrivacySettings: () => void;
  onReload: () => void;
  onSetAdBlocking: (
    mode: WebViewAdBlocking | null,
    scope: ShieldScope,
  ) => void;
  onSetPrivacyProtection: (
    protection: WebViewPrivacyProtection,
    on: boolean | null,
    scope: ShieldScope,
  ) => void;
  /** Opens the History app, from Back's and Forward's menus. */
  onShowAllHistory: () => void;
  /** Stores a site permission for the page's site. */
  onSetSitePermission: (
    permission: WebViewPermission,
    setting: WebViewPermissionSetting,
  ) => void;
  onStop: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  /** The permission request the page is waiting on, if any. */
  permissionRequest: PermissionRequest | undefined;
  /** The browser's security state for {@link Props.address}. */
  security: ConnectionSafety;
  /** The page's site's permission settings. */
  sitePermissions: readonly SitePermission[];
  /** Visited addresses, oldest first. */
  visited: readonly string[];
  /** Recent visits in this tab's profile and partition, newest first. */
  visits?: readonly { title: string; url: string }[] | undefined;
  /** The page zoom factor; 1 is 100%. */
  zoom: number;
};

const NIX_SEARCH = { url: "https://search.nixos.org/packages?query=%s" };
const KEYWORD_LABELS = new Map([
  ["@app", "Search Apps"],
  ["@bookmarks", "Search Bookmarks"],
  ["@history", "Search History"],
  ["@tabs", "Search Tabs"],
]);

/**
 * A browser window's toolbar: history controls, the page's browser profile,
 * address field with the connection and site permissions, and zoom.
 * The desk's downloads show on the bar instead.
 *
 * Follows Chromium's layout, which users already know.
 */
export const AddressBar = ({
  address,
  addressRef,
  blankTab,
  bookmarkProfile,
  launching = false,
  canGoBack,
  canGoForward,
  history,
  historyScope,
  holdZoom,
  isPrivate,
  loadProgress,
  loading,
  mediaDevices,
  onOpenBlockedPopup,
  onOpenPrivacySettings,
  onSetAdBlocking,
  onSetPrivacyProtection,
  onBack,
  onBackInNewWindow,
  onForward,
  onForwardInNewWindow,
  onNavigate,
  onReload,
  onSetSitePermission,
  onShowAllHistory,
  onStop,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  permissionRequest,
  profile,
  privacy,
  security,
  sitePermissions,
  suggest,
  suggestHistory,
  suggestSearch,
  tabs,
  opening = false,
  visited,
  visits,
  zoom,
}: Props) => {
  // Typing is discarded when the address changes. Reset during render, not in
  // an effect, to avoid a frame showing stale text over the new page.
  const displayed = address === "about:blank" ? "" : address;
  const [edit, setEdit] = useState({
    address,
    complete: false,
    typed: displayed,
  });
  if (edit.address !== address) {
    setEdit({ address, complete: false, typed: displayed });
  }
  const typed = edit.address === address ? edit.typed : displayed;
  const [completionOpen, setCompletionOpen] = useState(false);
  const focusedInput = useRef<HTMLInputElement | undefined>(undefined);
  const query = typed.trim();
  const bookmarks = useContext(AddressBookmarks);
  const sites = useContext(AddressSiteSearches);
  const separator = typed.search(/\s/);
  const keyword = (
    separator === -1 ? typed : typed.slice(0, separator)
  ).toLowerCase();
  const site =
    sites.find(({ keyword: name }) => name === keyword) ??
    (keyword === "@nix" ? NIX_SEARCH : undefined);
  const appsOnly = /^@app(?:\s+|$)/i.test(query);
  const bookmarkQuery = /^@bookmarks(?:\s+|$)/i.exec(query);
  const tabQuery = /^@tabs(?:\s+|$)/i.exec(query);
  const historyQuery = /^@history(?:\s+|$)/i.exec(query);
  const historyText =
    historyQuery === null ? query : query.slice(historyQuery[0].length);
  const tabsOnly = tabQuery !== null;
  const siteLabel =
    site === undefined ? undefined : `Search ${new URL(site.url).hostname}`;
  const modeLabel =
    separator === -1 ? undefined : (siteLabel ?? KEYWORD_LABELS.get(keyword));
  const modeText = modeLabel === undefined ? typed : typed.slice(separator + 1);
  const completingKeyword =
    query.startsWith("@") &&
    [
      "@tabs",
      "@history",
      "@bookmarks",
      "@app",
      "@nix",
      ...sites.map(({ keyword }) => keyword),
    ].some((keyword) => keyword.startsWith(query.toLowerCase()));
  const ordinary =
    !tabsOnly &&
    !appsOnly &&
    site === undefined &&
    historyQuery === null &&
    bookmarkQuery === null &&
    !completingKeyword;
  const ordinaryAppQuery =
    ordinary &&
    (blankTab !== undefined || (typed !== displayed && query !== ""))
      ? query
      : undefined;
  const apps = useAddressApps(
    appsOnly ? query.slice("@app".length).trim() : ordinaryAppQuery,
    isPrivate,
  );
  const chromium = useBrowserSuggestions(
    suggest,
    ordinary && (typed !== displayed || blankTab !== undefined) ? query : "",
  );
  const typedSite = typedAddress(query);
  const explicitSite = typedSite?.kind === TypedAddressKind.Site;
  const searchProvider = useMemo<Suggest | undefined>(
    () =>
      suggestSearch === undefined
        ? undefined
        : async (query) =>
            (await suggestSearch(query))
              .filter((label) => label.toLowerCase() !== query.toLowerCase())
              .map((label) => ({
                description: "Search",
                label,
                search: true,
                url: googleUrl(label),
              })),
    [suggestSearch],
  );
  const searches = useBrowserSuggestions(
    searchProvider,
    ordinary &&
      !isPrivate &&
      !explicitSite &&
      typed !== displayed &&
      isWebSuggestionQuery(query)
      ? query
      : "",
  );
  const historyProvider = useMemo<Suggest | undefined>(
    () =>
      suggestHistory === undefined
        ? undefined
        : async (query) =>
            (await suggestHistory(query)).map(({ title, url }) => ({
              description: title,
              label: title || url,
              search: false,
              url,
            })),
    [suggestHistory],
  );
  const older = useBrowserSuggestions(
    historyProvider,
    !isPrivate && (historyQuery !== null || (ordinary && typed !== displayed))
      ? historyText
      : "",
  );
  const pickScope = isPrivate ? undefined : historyScope;
  const rankedVisits = rankedHistory(
    [
      ...(visits ?? []),
      ...(older ?? []).map(({ description, url }) => ({
        title: description,
        url,
      })),
    ],
    pickScope,
    historyText,
  );
  const historyMatches = rankedVisits.map(({ visit }) => visit);
  const openHistory = (url: string) => {
    rememberHistoryPick(pickScope, historyText, url);
    onNavigate(url);
  };
  const learned =
    ordinary && !explicitSite && suggest === undefined
      ? rankedVisits.find(
          ({ score, visit }) => score > 0 && matchesVisit(visit, query),
        )?.visit
      : undefined;
  const localRows = suggestionsFor(typed, visited, onNavigate);
  // Older engines do not mark the default. Keep their provider ordering.
  const defaultMatch = chromium?.find(({ defaultMatch }) => defaultMatch);
  const ranked =
    chromium === undefined || defaultMatch === undefined
      ? chromium
      : [defaultMatch, ...chromium.filter((match) => match !== defaultMatch)];
  const chromiumRows = ranked
    ?.filter(
      ({ description, url }) =>
        !explicitSite || url !== typedSite.url || description !== "",
    )
    .map(({ description, label, search, url }) => {
      // Chromium puts the address in contents and the page title in description.
      const titledSite = !search && description !== "";
      const siteDetail = titledSite ? label : undefined;
      return {
        description: search ? description || "Search" : siteDetail,
        label: titledSite ? description : label,
        text: search ? label : url,
        value: () => {
          onNavigate(url);
        },
      };
    });
  // If Chromium's default is not a usable navigation, Enter keeps the
  // meaning of the typed text. The other matches remain selectable.
  const noDefault =
    defaultMatch === undefined &&
    chromium?.some(({ defaultMatch }) => defaultMatch === false) === true;
  const directRows = explicitSite || noDefault ? localRows.slice(0, 1) : [];
  const webRows =
    chromiumRows === undefined || chromiumRows.length === 0
      ? [
          ...localRows.slice(0, 1),
          ...visitSuggestions(historyMatches, query, openHistory).filter(
            ({ text }) => !localRows.some((row) => row.text === text),
          ),
          ...localRows.slice(1),
        ]
      : [...directRows, ...chromiumRows];
  const appRows = apps.map(({ icon, launch, name }) => ({
    description: "App",
    icon:
      icon === undefined ? (
        <AppWindowIcon size={14} />
      ) : (
        <img alt="" className={appIconStyles} src={icon} />
      ),
    label: name,
    text: name,
    value: () => {
      launch(blankTab);
    },
  }));
  const appsFirst =
    blankTab !== undefined &&
    !explicitSite &&
    (query === "" ||
      appRows.some(({ label }) => label.toLowerCase() === query.toLowerCase()));
  const localDefault =
    suggest === undefined && ordinary && !explicitSite
      ? historyCompletion(historyMatches, query)
      : undefined;
  const tabRows = tabsOnly
    ? tabSuggestions(
        tabs ?? [],
        query.slice(tabQuery[0].length),
        displayed,
        () => {
          setEdit({ address, complete: false, typed: displayed });
          setCompletionOpen(false);
        },
      )
    : [];
  const historyOrTabRows =
    historyQuery === null
      ? tabRows
      : visitSuggestions(historyMatches, historyText, openHistory);
  const keywordRows =
    bookmarkQuery === null
      ? historyOrTabRows
      : findBookmarks(
          bookmarks.filter(
            ({ profile }) =>
              profile === undefined || profile === bookmarkProfile,
          ),
          query.slice(bookmarkQuery[0].length),
          8,
        ).map(({ name, url }) => ({
          description: url,
          label: name,
          text: url,
          value: () => {
            onNavigate(url);
          },
        }));

  // Keep the provider's selected suffix out of the query. Only the user's
  // edit (including accepting or deleting the suffix) changes what we ask.
  const suffix =
    completionOpen &&
    !launching &&
    edit.complete &&
    typed === query &&
    !explicitSite &&
    (learned === undefined || localDefault?.visit.url === learned.url) &&
    !(appsFirst && appRows.length > 0)
      ? (defaultMatch?.inlineCompletion ?? localDefault?.suffix ?? "")
      : "";
  const defaultVisit =
    learned ?? (suffix === "" ? undefined : localDefault?.visit);
  const webWithDefault =
    defaultVisit === undefined
      ? webRows
      : [
          visitRow(defaultVisit, openHistory),
          ...webRows.filter(({ text }) => text !== defaultVisit.url),
        ];
  const searchRows = (searches ?? [])
    .filter(({ label }) => !webWithDefault.some(({ text }) => text === label))
    .slice(0, 5)
    .map(({ label, url }) =>
      lineFor(AddressSuggestion.Search(label, url), () => {
        onNavigate(url);
      }),
    );
  const completed = typed + suffix;
  useLayoutEffect(() => {
    if (suffix !== "") {
      focusedInput.current?.setSelectionRange(typed.length, completed.length);
    }
  }, [completed, suffix, typed.length]);

  const siteUrl =
    site === undefined || modeLabel === undefined || modeText.trim() === ""
      ? undefined
      : site.url.replaceAll("%s", encodeURIComponent(modeText.trim()));
  const siteRows: readonly Suggestion<() => void>[] =
    siteUrl === undefined
      ? []
      : [
          {
            description: siteLabel,
            label: modeText.trim(),
            text: modeText,
            value: () => {
              onNavigate(siteUrl);
            },
          },
        ];
  const nonSiteRows = appsOnly ? appRows : keywordRows;
  const modeRows = site === undefined ? nonSiteRows : siteRows;

  const type = (next: string) => {
    if (
      modeLabel !== undefined &&
      /^[a-z]+:/i.test(next) &&
      next !== modeText &&
      keywordRows.some(({ text }) => text === next)
    ) {
      setEdit({ address, complete: false, typed: next });
    } else {
      setEdit({
        address,
        complete: next.length > modeText.length,
        typed: modeLabel === undefined ? next : `${keyword} ${next}`,
      });
    }
  };

  // Enter on an empty line does nothing, as in other browsers.
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!launching && siteUrl !== undefined) {
      onNavigate(siteUrl);
      return;
    }
    const action = launching || !ordinary ? undefined : typedAddress(typed);
    if (action !== undefined) {
      if (defaultVisit === undefined) {
        onNavigate(action.url);
      } else {
        openHistory(defaultVisit.url);
      }
    }
  };

  return (
    <form
      className={barStyles}
      data-private={isPrivate ? "" : undefined}
      onSubmit={submit}
    >
      <div className={historyStyles}>
        <HistoryButton
          disabled={!canGoBack}
          history={history}
          isPrivate={isPrivate}
          label="Back"
          onShowAllHistory={onShowAllHistory}
          onStep={onBack}
          onStepInNewWindow={onBackInNewWindow}
        >
          <AnimatedCaretIcon pointing="left" size={16} />
        </HistoryButton>
        <HistoryButton
          disabled={!canGoForward}
          history={history}
          isPrivate={isPrivate}
          label="Forward"
          onShowAllHistory={onShowAllHistory}
          onStep={onForward}
          onStepInNewWindow={onForwardInNewWindow}
        >
          <AnimatedCaretIcon pointing="right" size={16} />
        </HistoryButton>
        {/* One button for Reload and Stop, since only one applies at a time. */}
        <Button
          label={loading ? "Stop" : "Reload"}
          onClick={loading ? onStop : onReload}
          rounded
          size="sm"
          variant="ghost"
        >
          <AnimatedReloadIcon loading={loading} size={16} />
        </Button>
      </div>
      {profile === undefined ? (
        isPrivate && (
          <span className={privateStyles}>
            <DetectiveIcon size={16} weight="fill" />
            Private
          </span>
        )
      ) : (
        <ProfileMenu {...profile} url={address} />
      )}
      <Autocomplete<() => void>
        aria-label="Address"
        autoComplete="off"
        // An empty box shows suggestions without picking one for Enter.
        autoHighlight={modeText.trim() !== ""}
        disabled={launching}
        filled
        // Highlighting a result must not rewrite the user's edit. The
        // selected suffix above owns inline completion for this field.
        inlineCompletion={false}
        onBlur={() => {
          focusedInput.current = undefined;
          setEdit({ address, complete: false, typed });
        }}
        onFocus={(event) => {
          focusedInput.current = event.currentTarget;
          if (blankTab !== undefined) {
            setCompletionOpen(true);
          }
        }}
        onKeyDown={(event) => {
          const input = event.currentTarget;
          if (
            event.key === "Backspace" &&
            modeLabel !== undefined &&
            modeText === ""
          ) {
            event.preventDefault();
            setEdit({ address, complete: false, typed: "" });
          } else if (
            event.key === "ArrowRight" &&
            suffix !== "" &&
            input.selectionStart === typed.length &&
            input.selectionEnd === completed.length
          ) {
            event.preventDefault();
            input.setSelectionRange(completed.length, completed.length);
            setEdit({ address, complete: false, typed: completed });
          }
        }}
        onOpenChange={setCompletionOpen}
        onSuggestionTaken={(take) => {
          take();
        }}
        onValueChange={type}
        open={!launching && !opening && completionOpen}
        prefixButtons={
          modeLabel === undefined ? (
            <>
              <ConnectionIndicator security={security} url={address} />
              <SitePermissions
                devices={mediaDevices}
                onSet={onSetSitePermission}
                permissions={sitePermissions}
                request={permissionRequest}
                url={address}
              />
            </>
          ) : (
            <span className={modeStyles}>{modeLabel}</span>
          )
        }
        ref={addressRef}
        size="sm"
        spellCheck={false}
        suffixButtons={
          <>
            {launching && <Loading layout="glyph">Opening app…</Loading>}
            {privacy !== undefined && (
              <>
                {privacy.blockedPopups.length > 0 && (
                  <BlockedPopups
                    onAllowSite={() => {
                      onSetPrivacyProtection("blockPopups", false, "site");
                      for (const popup of privacy.blockedPopups) {
                        if (popup.reason === "noClick") {
                          onOpenBlockedPopup(popup.id);
                        }
                      }
                    }}
                    onOpen={onOpenBlockedPopup}
                    popups={privacy.blockedPopups}
                    site={privacy.site}
                  />
                )}
                <SiteShield
                  onOpenSettings={onOpenPrivacySettings}
                  onReload={onReload}
                  onSet={onSetAdBlocking}
                  onSetProtection={onSetPrivacyProtection}
                  privacy={privacy}
                />
              </>
            )}
          </>
        }
        suggestions={
          ordinary
            ? orderedRows(appsFirst, appRows, [
                ...webWithDefault,
                ...searchRows,
              ])
            : modeRows
        }
        value={modeLabel === undefined ? completed : modeText}
      />
      {/* At the inline end, as in Chrome, and only while the page is
          zoomed or the zoom popup shows. Styled as a capsule beside
          the address field. */}
      {(!isUnzoomed(zoom) || holdZoom) && (
        <div aria-label="Zoom" className={zoomStyles} role="group">
          <Button
            disabled={isFullyZoomedOut(zoom)}
            label="Zoom out"
            onClick={onZoomOut}
            rounded
            size="xs"
            variant="ghost"
          >
            <AnimatedMinusIcon size={12} />
          </Button>
          <span aria-hidden className={dividerStyles} />
          {/* The zoom level; pressing it resets to 100%. Fixed width so the
            bar does not shift as the number changes. */}
          <span className={readoutStyles}>
            <Button
              onClick={onZoomReset}
              rounded
              size="xs"
              title="Reset zoom"
              variant="ghost"
            >
              {zoomPercent(zoom)}
            </Button>
          </span>
          <span aria-hidden className={dividerStyles} />
          <Button
            disabled={isFullyZoomedIn(zoom)}
            label="Zoom in"
            onClick={onZoomIn}
            rounded
            size="xs"
            variant="ghost"
          >
            <AnimatedPlusIcon size={12} weight="bold" />
          </Button>
        </div>
      )}
      {loading && (
        <div
          aria-label="Loading"
          aria-valuenow={Math.round(loadProgress * 100)}
          className={loadingStyles}
          role="progressbar"
          style={filledTo(loadProgress)}
        />
      )}
    </form>
  );
};

/**
 * Inline style handing `progress` to `loadingStyles` as `--load-progress`.
 * Inline because Panda only extracts build-time literals.
 */
const modeStyles = css({
  borderInlineEnd: "1px solid {colors.border}",
  color: "muted",
  paddingInline: 2,
  whiteSpace: "nowrap",
});

const filledTo = (
  progress: number,
): CSSProperties & Record<`--${string}`, string> => ({
  "--load-progress": String(progress),
});

/** The suggestion list for the typed text. */
const orderedRows = (
  appsFirst: boolean,
  apps: readonly Suggestion<() => void>[],
  web: readonly Suggestion<() => void>[],
) =>
  appsFirst
    ? [...apps, ...web]
    : [...web.slice(0, 2), ...apps, ...web.slice(2)];

const tabSuggestions = (
  tabs: readonly AddressTab[],
  query: string,
  address: string,
  reset: () => void,
): readonly Suggestion<() => void>[] => {
  const words = query.toLowerCase().split(/\s+/);
  return tabs
    .filter(({ title, url }) => {
      const text = `${title} ${url}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .slice(0, 8)
    .map(({ title, url, switchTo }) => ({
      description: title === "" ? "Switch to tab" : url,
      label: title || url || "New tab",
      // Base UI fills this on selection; switching leaves this page's address.
      text: address,
      value: () => {
        reset();
        switchTo();
      },
    }));
};

/** History matches use the page title and address, in recency order. */
const visitSuggestions = (
  visits: readonly { title: string; url: string }[],
  query: string,
  navigate: (url: string) => void,
): readonly Suggestion<() => void>[] => {
  return visits
    .filter((visit) => matchesVisit(visit, query))
    .slice(0, 8)
    .map((visit) => visitRow(visit, navigate));
};

const matchesVisit = (
  { title, url }: { title: string; url: string },
  query: string,
): boolean => {
  const text = `${title} ${url}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
};

const visitRow = (
  { title, url }: { title: string; url: string },
  navigate: (url: string) => void,
): Suggestion<() => void> => ({
  description: title === "" ? "History" : url,
  icon: <ClockCounterClockwiseIcon size={14} />,
  label: title || url,
  text: url,
  value: () => {
    navigate(url);
  },
});

/** Complete URL prefixes, not matches found only in a title or mid-address. */
const historyCompletion = (
  visits: readonly { title: string; url: string }[],
  query: string,
) => {
  if (query === "" || /\s/.test(query)) {
    return undefined;
  }
  const prefix = query.toLowerCase();
  for (const visit of visits) {
    const address = visit.url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    if (
      address.length > query.length &&
      address.toLowerCase().startsWith(prefix)
    ) {
      return { suffix: address.slice(query.length), visit };
    }
  }
  return undefined;
};

const suggestionsFor = (
  typed: string,
  visited: readonly string[],
  navigate: (url: string) => void,
): readonly Suggestion<() => void>[] =>
  addressSuggestions(typed, visited).map((suggestion) =>
    lineFor(suggestion, () => {
      navigate(suggestion.url);
    }),
  );

/**
 * One suggestion as a list line.
 *
 * `text` fills the field when the line is highlighted. For a search it is the
 * query, not the search URL, so the user can keep editing their words.
 */
const lineFor = (
  suggestion: AddressSuggestion,
  take: () => void,
): Suggestion<() => void> => {
  switch (suggestion.kind) {
    case AddressSuggestionKind.Search: {
      return {
        description: "Search",
        icon: <MagnifyingGlassIcon size={14} />,
        label: suggestion.query,
        text: suggestion.query,
        value: take,
      };
    }
    case AddressSuggestionKind.Site: {
      return {
        description: "Open",
        icon: <GlobeSimpleIcon size={14} />,
        label: suggestion.url,
        text: suggestion.url,
        value: take,
      };
    }
    case AddressSuggestionKind.Visited: {
      return {
        description: "Visited",
        icon: <ClockCounterClockwiseIcon size={14} />,
        label: suggestion.url,
        text: suggestion.url,
        value: take,
      };
    }
  }
};

// The open tab's surface, so the bar reads as chrome, not page, and joins the
// tab above. A private window's bar is tinted its own color, so it is
// never mistaken for an ordinary one.
const appIconStyles = css({
  blockSize: 4,
  inlineSize: 4,
  objectFit: "contain",
});

const barStyles = hstack({
  // The address in 13px, the desktop's text size, rather than the field's.
  "& input[aria-label=Address]": { fontSize: "ui" },
  "&[data-private]": {
    backgroundColor:
      "color-mix(in oklab, {colors.private} 35%, {colors.background})",
    borderBlockEndColor: "private",
  },
  backgroundColor: "chrome",
  borderBlockEnd: "1px solid {colors.border}",
  flex: "none",
  gap: 2,
  paddingBlock: 1.5,
  paddingInline: 2,
  // Anchors the loading bar.
  position: "relative",
});

// A solid capsule before the address, so a private window says so in words
// as well as color.
const privateStyles = hstack({
  backgroundColor: "private",
  blockSize: 6,
  borderRadius: "full",
  color: "background",
  flex: "none",
  fontSize: "sm",
  fontWeight: "semibold",
  gap: 1,
  paddingInline: 2.5,
});

// Tighter than the bar's gap, so the three buttons read as one group.
const historyStyles = hstack({
  flex: "none",
  gap: 0.5,
});

// Matches the address field's height, fill and corners. The buttons are a
// size smaller so they sit inside its edge.
const zoomStyles = hstack({
  backgroundColor: "card",
  blockSize: 6,
  borderRadius: "lg",
  flex: "none",
  gap: 1,
  paddingInline: 0.5,
});

// Fits the widest value, 500%, with fixed-width digits.
const readoutStyles = css({
  display: "inline-flex",
  fontVariantNumeric: "tabular-nums",
  justifyContent: "center",
  minInlineSize: 14,
});

const dividerStyles = css({
  backgroundColor: "border",
  blockSize: 3,
  flex: "none",
  inlineSize: "1px",
});

// A bar along the address bar's bottom edge, over the border, filled as far as
// the page has loaded. Grows from the left: `transform-origin` takes no
// logical keyword.
const loadingStyles = css({
  _before: {
    backgroundColor: "accent",
    content: '""',
    inset: 0,
    position: "absolute",
    transform: "scaleX(var(--load-progress))",
    transformOrigin: "left",
    transition: "transform {durations.normal} {easings.out}",
  },
  blockSize: 0.5,
  insetBlockEnd: "-1px",
  insetInline: 0,
  overflow: "hidden",
  pointerEvents: "none",
  position: "absolute",
});
