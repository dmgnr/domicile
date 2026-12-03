import { describe, expect, it } from "bun:test";
import { ConnectionSafety } from "@domicile-desktop/manganese-address/connection-safety";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { css } from "../styled-system/css";
import { AddressBar } from "./AddressBar";
import { AddressApps } from "./address-apps";
import { AddressBookmarks } from "./address-bookmarks";
import type { PageHistoryChoice } from "./page-history";

/** Shared props; each case overrides what it tests. */
const BAR = {
  address: "https://example.com",
  canGoBack: false,
  canGoForward: false,
  history: undefined,
  holdZoom: false,
  isPrivate: false,
  loading: false,
  loadProgress: 0,
  onBack: () => undefined,
  onBackInNewWindow: () => undefined,
  onForward: () => undefined,
  onForwardInNewWindow: () => undefined,
  onNavigate: () => undefined,
  onOpenBlockedPopup: () => undefined,
  onOpenPrivacySettings: () => undefined,
  onReload: () => undefined,
  onSetAdBlocking: () => undefined,
  onSetPrivacyProtection: () => undefined,
  onSetSitePermission: () => undefined,
  onShowAllHistory: () => undefined,
  onStop: () => undefined,
  onZoomIn: () => undefined,
  onZoomOut: () => undefined,
  onZoomReset: () => undefined,
  permissionRequest: undefined,
  privacy: undefined,
  security: ConnectionSafety.Secure,
  sitePermissions: [],
  visited: ["https://example.com"],
  zoom: 1,
} as const;

const address = (): HTMLInputElement =>
  screen.getByRole("combobox", { name: "Address" });

const control = (name: string): HTMLElement =>
  screen.getByRole("button", { name });

/** A middle click, which arrives as `auxclick`, not `click`. */
const middleClick = (): MouseEvent =>
  new MouseEvent("auxclick", { bubbles: true, button: 1 });

describe("AddressBar", () => {
  it("keeps a trailing space while editing the address in an existing tab", async () => {
    const { promise, resolve } = Promise.withResolvers<string[]>();
    render(<AddressBar {...BAR} suggestSearch={() => promise} />);
    const user = userEvent.setup();
    await user.clear(address());
    await user.type(address(), "music ");
    resolve(["music theory"]);
    await screen.findByRole("option", { name: /music theory/ });
    expect(address()).toHaveValue("music ");
    await user.keyboard("theory");
    expect(address()).toHaveValue("music theory");
  });

  it("promotes picked history above newer matches only in the same profile", async () => {
    const opened: string[] = [];
    const music = "https://music.youtube.com/";
    const props = {
      ...BAR,
      address: "about:blank",
      onNavigate: (url: string) => {
        opened.push(url);
      },
      visits: [
        { title: "Songs news", url: "https://news.example.com/songs" },
        { title: "YouTube Music songs", url: music },
      ],
    };
    const user = userEvent.setup();
    const first = render(<AddressBar {...props} historyScope="ranking-work" />);
    await user.type(address(), "songs");
    await user.click(screen.getByRole("option", { name: /YouTube Music/ }));
    first.unmount();

    const next = render(<AddressBar {...props} historyScope="ranking-work" />);
    await user.type(address(), "songs");
    expect(screen.getAllByRole("option")[0]).toHaveTextContent("YouTube Music");
    await user.keyboard("{Enter}");
    expect(opened).toEqual([music, music]);
    next.unmount();

    render(<AddressBar {...props} historyScope="ranking-personal" />);
    await user.type(address(), "songs");
    expect(screen.getAllByRole("option")[0]).not.toHaveTextContent(
      "YouTube Music",
    );
  });

  it("turns a keyword into a label and leaves only the query editable", async () => {
    render(<AddressBar {...BAR} address="about:blank" />);
    await userEvent.type(address(), "@history music");
    expect(screen.getByText("Search History")).toBeVisible();
    expect(address()).toHaveValue("music");
    await userEvent.clear(address());
    await userEvent.keyboard("{Backspace}");
    expect(screen.queryByText("Search History")).toBeNull();
    expect(address()).toHaveValue("");
  });

  it("searches Nix packages directly from its keyword mode", async () => {
    const opened: string[] = [];
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        onNavigate={(url) => {
          opened.push(url);
        }}
      />,
    );
    await userEvent.type(address(), "@nix ripgrep{Enter}");
    expect(opened).toEqual(["https://search.nixos.org/packages?query=ripgrep"]);
  });
  it("adds older history to immediate local matches without sending the keyword", async () => {
    const asked: string[] = [];
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        suggestHistory={(query) => {
          asked.push(query);
          return Promise.resolve([
            {
              title: "Music archive",
              url: "https://archive.example.com/music",
            },
          ]);
        }}
        visits={[{ title: "Music guide", url: "https://example.com/music" }]}
      />,
    );
    await userEvent.type(address(), "@history music");
    expect(screen.getByRole("option", { name: /Music guide/ })).toBeVisible();
    expect(
      await screen.findByRole("option", { name: /Music archive/ }),
    ).toBeVisible();
    expect(asked).toEqual(["music"]);
  });

  it("filters previous suggestions while the next query is pending", async () => {
    const next = Promise.withResolvers<string[]>();
    const opened: string[] = [];
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        onNavigate={(url) => {
          opened.push(url);
        }}
        suggestSearch={async (query) =>
          query === "pow" ? ["power tool", "power outage"] : next.promise
        }
      />,
    );
    await userEvent.type(address(), "pow");
    await screen.findByRole("option", { name: /power tool/ });
    await userEvent.type(address(), " tl");
    expect(screen.getByRole("option", { name: /power tool/ })).toBeVisible();
    expect(screen.queryByRole("option", { name: /power outage/ })).toBeNull();
    await userEvent.keyboard("{Enter}");
    expect(opened).toEqual(["https://google.com/search?q=pow%20tl"]);
  });

  it("shows local history and web suggestions without waiting for Chromium", async () => {
    const { promise, resolve } = Promise.withResolvers<string[]>();
    const chromium = Promise.withResolvers<[]>();
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        suggest={() => chromium.promise}
        suggestSearch={() => promise}
        visits={[{ title: "Music guide", url: "https://example.com/music" }]}
      />,
    );
    await userEvent.type(address(), "music");
    expect(screen.getByRole("option", { name: /Music guide/ })).toBeVisible();
    resolve(["music theory"]);
    expect(
      await screen.findByRole("option", { name: /music theory/ }),
    ).toBeVisible();
    expect(screen.getByRole("option", { name: /Music guide/ })).toBeVisible();
  });

  it("searches configured bookmarks without sending the keyword to Chromium", async () => {
    const queries: string[] = [];
    const opened: string[] = [];
    render(
      <AddressBookmarks
        value={[
          { name: "Music guide", url: "https://example.com/guide" },
          { name: "News", url: "https://example.com/news" },
          {
            name: "Music elsewhere",
            profile: "personal",
            url: "https://example.com/other",
          },
        ]}
      >
        <AddressBar
          {...BAR}
          address="about:blank"
          bookmarkProfile="work"
          onNavigate={(url) => {
            opened.push(url);
          }}
          suggest={(query) => {
            queries.push(query);
            return Promise.resolve([]);
          }}
        />
      </AddressBookmarks>,
    );

    await userEvent.type(address(), "@bookmarks music");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await userEvent.keyboard("{Enter}");

    expect(opened).toEqual(["https://example.com/guide"]);
    expect(queries).toEqual([]);
  });

  it("switches to a matching tab without searching the web", async () => {
    const switched: string[] = [];
    const navigated: string[] = [];
    const queried: string[] = [];
    render(
      <AddressBar
        {...BAR}
        onNavigate={(url) => {
          navigated.push(url);
        }}
        suggest={(query) => {
          queried.push(query);
          return Promise.resolve([]);
        }}
        tabs={[
          {
            switchTo: () => {
              switched.push("music");
            },
            title: "YouTube Music",
            url: "https://music.youtube.com/",
          },
          {
            switchTo: () => {
              switched.push("docs");
            },
            title: "Docs",
            url: "https://docs.example.com/",
          },
        ]}
      />,
    );
    await userEvent.clear(address());
    await userEvent.type(address(), "@tabs music");

    expect(screen.getByRole("option", { name: /YouTube Music/ })).toBeVisible();
    expect(screen.queryByRole("option", { name: /Docs/ })).toBeNull();
    await userEvent.keyboard("{Enter}");

    expect(switched).toEqual(["music"]);
    expect(navigated).toEqual([]);
    expect(queried).toEqual([]);
    expect(address()).toHaveValue(BAR.address);
  });

  it("completes a visited address and opens it on Enter without Chromium", async () => {
    const opened: string[] = [];
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        onNavigate={(url) => {
          opened.push(url);
        }}
        visits={[{ title: "YouTube Music", url: "https://music.youtube.com/" }]}
      />,
    );

    await userEvent.type(address(), "mus");
    expect(address()).toHaveValue("music.youtube.com");
    expect(address().selectionStart).toBe(3);
    expect(address().selectionEnd).toBe("music.youtube.com".length);
    await userEvent.keyboard("{Enter}");
    expect(opened).toEqual(["https://music.youtube.com/"]);
  });

  it("selects Chromium's inline suffix without turning it into a new query", async () => {
    const asked: string[] = [];
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        suggest={(query) => {
          asked.push(query);
          return Promise.resolve([
            {
              defaultMatch: true,
              description: "YouTube Music",
              inlineCompletion: "ic.youtube.com",
              label: "music.youtube.com",
              search: false,
              url: "https://music.youtube.com/",
            },
          ]);
        }}
      />,
    );
    await userEvent.type(address(), "mus");
    await screen.findByRole("option", { name: /YouTube Music/ });
    expect(address()).toHaveValue("music.youtube.com");
    expect(address().selectionStart).toBe(3);
    expect(address().selectionEnd).toBe("music.youtube.com".length);
    expect(asked).toEqual(["mus"]);
    await userEvent.keyboard("{ArrowRight}");
    expect(address()).toHaveValue("music.youtube.com");
    expect(address().selectionStart).toBe("music.youtube.com".length);
    expect(address().selectionEnd).toBe("music.youtube.com".length);
  });

  it("opens Chromium's default even when another match arrives first", async () => {
    const opened: string[] = [];
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        onNavigate={(url) => {
          opened.push(url);
        }}
        suggest={async () => [
          {
            defaultMatch: false,
            description: "YouTube Music",
            label: "music.youtube.com",
            search: false,
            url: "https://music.youtube.com/",
          },
          {
            defaultMatch: true,
            description: "",
            label: "mus",
            search: true,
            url: "https://search.example/?q=mus",
          },
        ]}
      />,
    );
    await userEvent.type(address(), "mus");
    await screen.findByRole("option", { name: /YouTube Music/ });
    await userEvent.keyboard("{Enter}");
    expect(opened).toEqual(["https://search.example/?q=mus"]);
  });

  it("does not take a Chromium result that is ineligible as a default", async () => {
    const opened: string[] = [];
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        onNavigate={(url) => {
          opened.push(url);
        }}
        suggest={async () => [
          {
            defaultMatch: false,
            description: "YouTube Music",
            label: "music.youtube.com",
            search: false,
            url: "https://music.youtube.com/",
          },
        ]}
      />,
    );
    await userEvent.type(address(), "mus");
    await screen.findByRole("option", { name: /YouTube Music/ });
    await userEvent.keyboard("{Enter}");
    expect(opened).toHaveLength(1);
    expect(new URL(opened[0] ?? "").searchParams.get("q")).toBe("mus");
  });

  it("shows history while Chromium is still waiting for the final suggestions", async () => {
    const final = Promise.withResolvers<[]>();
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        suggest={(_query, update) => {
          update?.([
            {
              description: "Local history page",
              label: "example.com",
              search: false,
              url: "https://example.com/",
            },
          ]);
          return final.promise;
        }}
      />,
    );
    await userEvent.type(address(), "exam");
    expect(
      await screen.findByRole("option", { name: /Local history page/ }),
    ).toBeVisible();
    await act(async () => {
      final.resolve([]);
      await final.promise;
    });
  });

  it("uses Chromium's ranked results instead of the local history fallback", async () => {
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        suggest={(query) =>
          Promise.resolve(
            query === "example"
              ? [
                  {
                    description: "Visited in this profile",
                    label: "A Chromium match",
                    search: false,
                    url: "https://example.com/history",
                  },
                ]
              : [],
          )
        }
      />,
    );
    await userEvent.type(address(), "example");
    expect(
      await screen.findByRole("option", { name: /A Chromium match/ }),
    ).toBeVisible();
    expect(
      screen.queryByRole("option", { name: /example.*Search/i }),
    ).toBeNull();
  });

  it("shows the history title first and the matching address beside it", async () => {
    render(
      <AddressBar
        {...BAR}
        address="about:blank"
        suggest={async () => [
          {
            description: "YouTube Music",
            label: "music.youtube.com",
            search: false,
            url: "https://music.youtube.com/",
          },
        ]}
      />,
    );
    await userEvent.type(address(), "mus");
    expect(
      await screen.findByRole("option", {
        name: "YouTube Music music.youtube.com",
      }),
    ).toBeVisible();

    await userEvent.clear(address());
    await userEvent.type(address(), "music.youtube.com");
    expect(
      await screen.findByRole("option", {
        name: "YouTube Music music.youtube.com",
      }),
    ).toBeVisible();
  });

  it("offers apps on focus but keeps a partial app match below the typed search", async () => {
    const picked: string[] = [];
    render(
      <AddressApps
        value={() =>
          Promise.resolve([
            {
              launch: (blank) => {
                picked.push(blank?.tab ?? "no blank tab");
              },
              name: "Discord",
            },
          ])
        }
      >
        <AddressBar
          {...BAR}
          address="about:blank"
          blankTab={{ stillBlank: () => true, tab: "browser:new" }}
          visited={[]}
        />
      </AddressApps>,
    );
    act(() => {
      address().focus();
    });
    expect(
      await screen.findByRole("option", { name: /Discord/ }),
    ).toBeVisible();
    await userEvent.keyboard("disc");
    expect(address()).toHaveValue("disc");
    expect(
      await screen.findByRole("option", { name: /disc.*Search/i }),
    ).toBeVisible();
    const app = await screen.findByRole("option", { name: "Discord App" });
    expect(screen.getAllByRole("option")[0]).not.toBe(app);
    await userEvent.click(app);
    expect(picked).toEqual(["browser:new"]);
  });

  it("waits for the opening tab to settle before showing suggestions", async () => {
    const props = {
      ...BAR,
      address: "about:blank",
      blankTab: { stillBlank: () => true, tab: "browser:new" },
    };
    const { rerender } = render(<AddressBar {...props} opening />);
    await userEvent.type(address(), "music");
    expect(screen.queryByRole("option")).toBeNull();
    rerender(<AddressBar {...props} />);
    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: /music.*Search/i }),
      ).toBeVisible();
    });
  });
  it("launches installed apps from autocomplete without navigating the page", async () => {
    const calls: string[] = [];
    render(
      <AddressApps
        value={(query) =>
          Promise.resolve(
            query === "disc"
              ? [
                  {
                    icon: "data:image/png;base64,cG5n",
                    launch: () => {
                      calls.push("Discord");
                    },
                    name: "Discord",
                  },
                ]
              : [],
          )
        }
      >
        <AddressBar
          {...BAR}
          onNavigate={(url) => {
            calls.push(url);
          }}
        />
      </AddressApps>,
    );
    const field = screen.getByRole("combobox", { name: "Address" });
    await userEvent.clear(field);
    await userEvent.type(field, "disc");
    const app = await screen.findByRole("option", { name: /Discord/ });
    expect(app.querySelector("img")).toHaveAttribute(
      "src",
      "data:image/png;base64,cG5n",
    );
    await userEvent.click(app);

    expect(calls).toEqual(["Discord"]);
  });

  it("disables the address while its app is opening", () => {
    const { rerender } = render(<AddressBar {...BAR} launching />);
    expect(screen.getByRole("combobox", { name: "Address" })).toBeDisabled();
    expect(screen.getByRole("status", { name: "Opening app…" })).toBeVisible();
    rerender(<AddressBar {...BAR} />);
    expect(screen.getByRole("combobox", { name: "Address" })).toBeEnabled();
    expect(screen.queryByRole("status", { name: "Opening app…" })).toBeNull();
  });

  it("shuts its lock when a page turns out to be secure", () => {
    const { rerender } = render(
      <AddressBar {...BAR} security={ConnectionSafety.Unstated} />,
    );
    expect(document.querySelector("[data-part=shackle]")).toBeNull();
    rerender(<AddressBar {...BAR} />);

    expect(document.querySelector("[data-part=shackle]")).not.toBeNull();
  });

  it("shows where the window was sent", () => {
    render(<AddressBar {...BAR} />);

    expect(address()).toHaveValue("https://example.com");
  });

  // The open tab above is the same color, so the two read as one piece of
  // chrome.
  it("is the same surface as the open tab above", () => {
    render(<AddressBar {...BAR} />);

    expect(address().closest("form")?.className).toContain(
      css({ backgroundColor: "chrome" }),
    );
  });

  describe("a private window", () => {
    it("says it is private beside the address", () => {
      render(<AddressBar {...BAR} isPrivate />);

      expect(screen.getByText("Private")).toBeInTheDocument();
    });

    it("says nothing of the kind for an ordinary window", () => {
      render(<AddressBar {...BAR} />);

      expect(screen.queryByText("Private")).toBeNull();
    });
  });

  describe("the profile button", () => {
    const PROFILES = [
      {
        color: "#0d9488",
        configSites: [],
        enabledExtensions: [],
        extensions: [],
        id: "personal",
        isDefault: true,
        isDefaultPrivate: false,
        isPrivate: false,
        lockedExtensions: [],
        name: "Personal",
        pinnedSites: [],
      },
      {
        color: "#d97706",
        configSites: [],
        enabledExtensions: [],
        extensions: [],
        id: "work",
        isDefault: false,
        isDefaultPrivate: false,
        isPrivate: false,
        lockedExtensions: [],
        name: "Work",
        pinnedSites: [],
      },
    ] as const;

    const withProfiles = (
      calls: string[],
      pinned?: { locked: boolean; profile: string; site: string },
      extensions?: readonly {
        enabled: boolean;
        icon: string;
        id: string;
        locked: boolean;
        name: string;
      }[],
    ) => ({
      extensions,
      onMove: (id: string) => {
        calls.push(`move ${id}`);
      },
      onOpenInNew: (id: string) => {
        calls.push(`open ${id}`);
      },
      onPin: (id: string) => {
        calls.push(`pin ${id}`);
      },
      onSwitchExtension: (id: string, on: boolean) => {
        calls.push(`switch ${id} ${on ? "on" : "off"}`);
      },
      pinned,
      profile: PROFILES[1],
      profiles: PROFILES,
    });

    it("names the page's profile, private or not", () => {
      render(<AddressBar {...BAR} isPrivate profile={withProfiles([])} />);

      expect(control("Browser profile: Work")).toBeInTheDocument();
      expect(screen.queryByText("Private")).toBeNull();
    });

    it("moves the page to another profile", async () => {
      const calls: string[] = [];
      render(<AddressBar {...BAR} profile={withProfiles(calls)} />);

      await userEvent.click(control("Browser profile: Work"));
      await userEvent.click(control("Move this page to Personal"));

      expect(calls).toStrictEqual(["move personal"]);
    });

    it("leaves the page where it is for its own profile", async () => {
      const calls: string[] = [];
      render(<AddressBar {...BAR} profile={withProfiles(calls)} />);

      await userEvent.click(control("Browser profile: Work"));
      await userEvent.click(control("Work, this page's profile"));

      expect(calls).toStrictEqual([]);
    });

    it("opens the page in a new window of a profile", async () => {
      const calls: string[] = [];
      render(<AddressBar {...BAR} profile={withProfiles(calls)} />);

      await userEvent.click(control("Browser profile: Work"));
      await userEvent.click(control("Open in a new Personal window"));

      expect(calls).toStrictEqual(["open personal"]);
    });

    it("opens the page in a new window of a profile Ctrl+clicked", async () => {
      const calls: string[] = [];
      render(<AddressBar {...BAR} profile={withProfiles(calls)} />);

      await userEvent.click(control("Browser profile: Work"));
      fireEvent.click(control("Move this page to Personal"), { ctrlKey: true });

      expect(calls).toStrictEqual(["open personal"]);
    });

    it("pins the page's site to a profile", async () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          profile={withProfiles(calls, {
            locked: false,
            profile: "work",
            site: "github.com/acme",
          })}
        />,
      );

      await userEvent.click(control("Browser profile: Work"));
      expect(
        control("github.com/acme opens in Work by default"),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        screen.getByText("github.com/acme is pinned to Work."),
      ).toBeVisible();
      await userEvent.click(
        control("Open github.com/acme in Personal by default"),
      );

      expect(calls).toStrictEqual(["pin personal"]);
    });

    it("says a site with no pin opens in the default profile", async () => {
      render(
        <AddressBar
          {...BAR}
          profile={withProfiles([], {
            locked: false,
            profile: "personal",
            site: "news.example",
          })}
        />,
      );

      await userEvent.click(control("Browser profile: Work"));

      expect(
        screen.getByText(
          "news.example opens in Personal, your default profile.",
        ),
      ).toBeVisible();
    });

    it("offers no pins for a site the config pins", async () => {
      render(
        <AddressBar
          {...BAR}
          profile={withProfiles([], {
            locked: true,
            profile: "work",
            site: "*.acme.com",
          })}
        />,
      );

      await userEvent.click(control("Browser profile: Work"));

      expect(
        screen.getByText("Your config opens *.acme.com in Work."),
      ).toBeVisible();
      expect(screen.queryByRole("button", { name: /by default$/ })).toBeNull();
    });

    it("switches the profile's extensions, but not those the config switches", async () => {
      const calls: string[] = [];
      const icon = "data:image/png;base64,";
      render(
        <AddressBar
          {...BAR}
          profile={withProfiles(calls, undefined, [
            { enabled: false, icon, id: "b", locked: false, name: "Bitwarden" },
            { enabled: true, icon, id: "o", locked: true, name: "1Password" },
          ])}
        />,
      );

      await userEvent.click(control("Browser profile: Work"));
      expect(screen.getByText("Extensions in Work")).toBeVisible();
      expect(screen.getByRole("switch", { name: "1Password" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      expect(
        screen.getByRole("img", { name: "Set in your config" }),
      ).toBeVisible();
      await userEvent.click(screen.getByRole("switch", { name: "Bitwarden" }));

      expect(calls).toStrictEqual(["switch b on"]);
    });

    it("offers no pins for a page that is no web site", async () => {
      render(<AddressBar {...BAR} profile={withProfiles([])} />);

      await userEvent.click(control("Browser profile: Work"));

      expect(screen.queryByRole("button", { name: /by default$/ })).toBeNull();
    });
  });

  describe("protections", () => {
    const PRIVACY = {
      blocked: 23,
      blockedPopups: [],
      mode: "standard",
      protections: {},
      setFor: "profile",
      site: "nytimes.com",
    } as const;

    it("sit at the end of the address field, with no count", () => {
      render(<AddressBar {...BAR} privacy={PRIVACY} />);

      const field = screen.getByRole("combobox", { name: "Address" });
      const shield = control("Protections");

      expect(
        field.compareDocumentPosition(shield) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(screen.queryByText(/23/)).toBeNull();
    });

    it("show nothing for a page that is never blocked", () => {
      render(<AddressBar {...BAR} />);

      expect(screen.queryByRole("button", { name: /^Protections/ })).toBeNull();
    });
  });

  it("puts the site permissions just after the connection", () => {
    render(<AddressBar {...BAR} />);

    const buttons = screen.getAllByRole("button");
    const connection = buttons.indexOf(
      screen.getByRole("button", { name: /^Connection/ }),
    );

    expect(buttons[connection + 1]).toBe(control("Site permissions"));
  });

  // One button for Reload and Stop, since only one applies at a time.
  describe("the reload button", () => {
    it("reloads the page while nothing is arriving", async () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          onReload={() => {
            calls.push("reload");
          }}
        />,
      );

      await userEvent.click(control("Reload"));

      expect(calls).toStrictEqual(["reload"]);
      expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    });

    it("becomes a stop button while a page is arriving", async () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          loading
          onStop={() => {
            calls.push("stop");
          }}
        />,
      );

      await userEvent.click(control("Stop"));

      expect(calls).toStrictEqual(["stop"]);
      expect(screen.queryByRole("button", { name: "Reload" })).toBeNull();
    });

    it("spins its arrow into the X, in the same drawing, as a page starts arriving", () => {
      const { rerender } = render(<AddressBar {...BAR} />);
      const svg = control("Reload").querySelector("svg");
      rerender(<AddressBar {...BAR} loading />);

      expect(control("Stop").querySelector("svg")).toBe(svg);
      expect(
        control("Stop").querySelector("[data-part=arrow]"),
      ).toHaveAttribute("data-state", "hidden");
    });
  });

  describe("the loading bar", () => {
    it("says how far a page that is arriving has loaded", () => {
      render(<AddressBar {...BAR} loading loadProgress={0.4} />);

      expect(
        screen.getByRole("progressbar", { name: "Loading" }),
      ).toHaveAttribute("aria-valuenow", "40");
    });

    it("is gone once the page has arrived", () => {
      render(<AddressBar {...BAR} />);

      expect(screen.queryByRole("progressbar")).toBeNull();
    });
  });

  // A button that would do nothing is disabled.
  describe("the history controls", () => {
    it("grays out what the history cannot reach", () => {
      render(<AddressBar {...BAR} />);

      expect(control("Back")).toBeDisabled();
      expect(control("Forward")).toBeDisabled();
    });

    it("sends the page back and forward when it can", async () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          canGoBack
          canGoForward
          onBack={() => {
            calls.push("back");
          }}
          onForward={() => {
            calls.push("forward");
          }}
        />,
      );

      await userEvent.click(control("Back"));
      await userEvent.click(control("Forward"));

      expect(calls).toStrictEqual(["back", "forward"]);
    });

    // As a middle click on Chrome's back button opens a tab.
    it("goes back and forward in a new window on a middle click or a Ctrl+click", () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          canGoBack
          canGoForward
          onBack={() => {
            calls.push("back");
          }}
          onBackInNewWindow={() => {
            calls.push("back in a new window");
          }}
          onForward={() => {
            calls.push("forward");
          }}
          onForwardInNewWindow={() => {
            calls.push("forward in a new window");
          }}
        />,
      );

      fireEvent(control("Back"), middleClick());
      fireEvent.click(control("Forward"), { ctrlKey: true });

      expect(calls).toStrictEqual([
        "back in a new window",
        "forward in a new window",
      ]);
    });

    it("leaves a right click alone", () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          canGoBack
          onBackInNewWindow={() => {
            calls.push("back in a new window");
          }}
        />,
      );

      fireEvent(
        control("Back"),
        new MouseEvent("auxclick", { bubbles: true, button: 2 }),
      );

      expect(calls).toStrictEqual([]);
    });
  });

  // As Chrome's back and forward menus.
  describe("the history menus", () => {
    const entry = (id: number, title: string) => ({
      favicon: "",
      id,
      title,
      url: `https://example.com/${id}`,
    });

    /** A history with `back` behind the page and `forward` ahead of it. */
    const historyOf = (
      back: ReturnType<typeof entry>[],
      forward: ReturnType<typeof entry>[] = [],
      went: string[] = [],
    ): PageHistoryChoice => ({
      go: (id) => {
        went.push(`go ${id}`);
      },
      goInNewWindow: (id) => {
        went.push(`new window ${id}`);
      },
      list: () => Promise.resolve({ back, forward }),
    });

    const menuItems = async (): Promise<string[]> => {
      const menu = await screen.findByRole("menu", undefined, {
        timeout: 2000,
      });
      return within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent ?? "");
    };

    it("lists the pages behind on a right click on Back, nearest first", async () => {
      render(
        <AddressBar
          {...BAR}
          canGoBack
          history={historyOf([entry(2, "Two"), entry(1, "One")])}
        />,
      );

      fireEvent.contextMenu(control("Back"));

      expect(await menuItems()).toStrictEqual([
        "Two",
        "One",
        "Show full history",
      ]);
    });

    it("lists the pages ahead on a right click on Forward", async () => {
      render(
        <AddressBar
          {...BAR}
          canGoForward
          history={historyOf([entry(1, "One")], [entry(3, "Three")])}
        />,
      );

      fireEvent.contextMenu(control("Forward"));

      expect(await menuItems()).toStrictEqual(["Three", "Show full history"]);
    });

    it("marks history menu entries as private in private tabs", async () => {
      render(
        <AddressBar
          {...BAR}
          canGoBack
          history={historyOf([entry(1, "One")])}
          isPrivate
        />,
      );

      fireEvent.contextMenu(control("Back"));

      expect(
        await screen.findByRole("menuitem", { name: "One" }),
      ).toHaveAttribute("data-domicile-private", "");
    });

    it("opens on holding Back, without going back", async () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          canGoBack
          history={historyOf([entry(1, "One")])}
          onBack={() => {
            calls.push("back");
          }}
        />,
      );

      // Found first: the open menu hides the rest of the page from queries.
      const back = control("Back");
      fireEvent.pointerDown(back, { button: 0 });
      expect(await menuItems()).toStrictEqual(["One", "Show full history"]);
      fireEvent.pointerUp(back, { button: 0 });
      fireEvent.click(back, { detail: 1 });

      expect(calls).toStrictEqual([]);
    });

    // The release after a long press lands on the menu's backdrop, so no
    // click follows it to the button.
    it("still goes back from the keyboard after a long press", async () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          canGoBack
          history={historyOf([entry(1, "One")])}
          onBack={() => {
            calls.push("back");
          }}
        />,
      );
      const back = control("Back");
      fireEvent.pointerDown(back, { button: 0 });
      await menuItems();
      fireEvent.click(back, { detail: 0 });

      expect(calls).toStrictEqual(["back"]);
    });

    it("goes back on a slow click from an engine without history entries", async () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          canGoBack
          onBack={() => {
            calls.push("back");
          }}
        />,
      );
      const back = control("Back");
      fireEvent.pointerDown(back, { button: 0 });
      await new Promise((resolve) => {
        setTimeout(resolve, 600);
      });
      fireEvent.pointerUp(back, { button: 0 });
      fireEvent.click(back, { detail: 1 });

      expect(calls).toStrictEqual(["back"]);
    });

    it("lists at most twelve pages, as Chrome does", async () => {
      const back = Array.from({ length: 20 }, (_, index) =>
        entry(index, `Page ${index}`),
      );
      render(<AddressBar {...BAR} canGoBack history={historyOf(back)} />);

      fireEvent.contextMenu(control("Back"));

      expect(await menuItems()).toHaveLength(13);
    });

    it("goes to a picked page, or opens it in a new window on a middle click or a Ctrl+click", async () => {
      const went: string[] = [];
      render(
        <AddressBar
          {...BAR}
          canGoBack
          history={historyOf([entry(2, "Two"), entry(1, "One")], [], went)}
        />,
      );

      fireEvent.contextMenu(control("Back"));
      await menuItems();
      fireEvent(screen.getByRole("menuitem", { name: "Two" }), middleClick());
      fireEvent.contextMenu(control("Back"));
      await menuItems();
      fireEvent.click(screen.getByRole("menuitem", { name: "Two" }), {
        ctrlKey: true,
      });
      fireEvent.contextMenu(control("Back"));
      await menuItems();
      await userEvent.click(screen.getByRole("menuitem", { name: "One" }));

      expect(went).toStrictEqual(["new window 2", "new window 2", "go 1"]);
    });

    it("opens the History app from Show full history", async () => {
      const opened = new Promise<void>((resolve) => {
        render(
          <AddressBar
            {...BAR}
            canGoBack
            history={historyOf([entry(1, "One")])}
            onShowAllHistory={resolve}
          />,
        );
      });

      fireEvent.contextMenu(control("Back"));
      await menuItems();
      await userEvent.click(
        screen.getByRole("menuitem", { name: "Show full history" }),
      );

      await opened;
    });

    it("opens nothing from an engine without history entries", () => {
      render(<AddressBar {...BAR} canGoBack />);

      fireEvent.contextMenu(control("Back"));

      expect(screen.queryByRole("menu")).toBeNull();
    });
  });

  describe("what Enter does", () => {
    it("loads a bare host over https", async () => {
      const sent: string[] = [];
      render(
        <AddressBar
          {...BAR}
          onNavigate={(url) => {
            sent.push(url);
          }}
        />,
      );

      await userEvent.clear(address());
      await userEvent.type(address(), "docs.example.com{Enter}");

      expect(sent).toStrictEqual(["https://docs.example.com"]);
    });

    it("searches for a line that is not an address", async () => {
      const sent: string[] = [];
      render(
        <AddressBar
          {...BAR}
          onNavigate={(url) => {
            sent.push(url);
          }}
        />,
      );

      await userEvent.clear(address());
      await userEvent.type(address(), "how tall is a giraffe{Enter}");

      expect(sent).toStrictEqual([
        "https://google.com/search?q=how%20tall%20is%20a%20giraffe",
      ]);
    });

    it("does nothing at all on an empty line", async () => {
      const sent: string[] = [];
      render(
        <AddressBar
          {...BAR}
          onNavigate={(url) => {
            sent.push(url);
          }}
        />,
      );

      await userEvent.clear(address());
      await userEvent.type(address(), "{Enter}");

      expect(sent).toStrictEqual([]);
    });
  });

  describe("the suggestions", () => {
    it("offers where the window has been, and loads the one that is taken", async () => {
      const sent: string[] = [];
      render(
        <AddressBar
          {...BAR}
          onNavigate={(url) => {
            sent.push(url);
          }}
          visited={["https://example.com", "https://docs.example.com/guide"]}
        />,
      );

      await userEvent.clear(address());
      await userEvent.type(address(), "docs");
      await userEvent.click(
        await screen.findByText("https://docs.example.com/guide"),
      );

      expect(sent).toStrictEqual(["https://docs.example.com/guide"]);
    });
  });

  it("goes back to showing the address when the window is sent somewhere else", async () => {
    const { rerender } = render(<AddressBar {...BAR} />);
    await userEvent.clear(address());
    await userEvent.type(address(), "half a typed add");

    rerender(<AddressBar {...BAR} address="https://docs.example.com" />);

    expect(address()).toHaveValue("https://docs.example.com");
  });

  // The indicator uses the browser's security state, not the URL scheme: an
  // `https://` page with an invalid certificate is not secure.
  it("carries the browser's verdict on the page it is showing", () => {
    render(
      <AddressBar
        {...BAR}
        address="https://expired.example.com"
        security={ConnectionSafety.Dangerous}
      />,
    );

    expect(control("Connection is not private")).toBeVisible();
  });

  describe("the zoom controls", () => {
    it("drives the zoom with each of its three", async () => {
      const calls: string[] = [];
      render(
        <AddressBar
          {...BAR}
          onZoomIn={() => {
            calls.push("in");
          }}
          onZoomOut={() => {
            calls.push("out");
          }}
          onZoomReset={() => {
            calls.push("reset");
          }}
          zoom={1.25}
        />,
      );

      await userEvent.click(control("Zoom in"));
      await userEvent.click(control("Zoom out"));
      await userEvent.click(control("125%"));

      expect(calls).toStrictEqual(["in", "out", "reset"]);
    });

    it("stays out of the way at 100%", () => {
      render(<AddressBar {...BAR} zoom={1} />);

      expect(screen.queryByRole("group", { name: "Zoom" })).toBeNull();
    });

    it("stays at 100% while the zoom popup hangs from it", () => {
      render(<AddressBar {...BAR} holdZoom zoom={1} />);

      expect(screen.getByRole("group", { name: "Zoom" })).toBeInTheDocument();
    });

    it("grays out zooming past either end", () => {
      const { rerender } = render(<AddressBar {...BAR} zoom={5} />);
      expect(control("Zoom in")).toBeDisabled();

      rerender(<AddressBar {...BAR} zoom={0.25} />);
      expect(control("Zoom out")).toBeDisabled();
    });
  });
});
