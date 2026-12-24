import { expect, vi } from "vitest";

/**
 * Starts watching every way a value could leave the page. Call the returned function after the
 * interaction: it fails if the page fetched, sent a beacon, logged, changed the URL, the history
 * or the title, stored anything, or left a field that Safari would keep in the tab history.
 */
export function watchForLeaks(): () => void {
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  const beacon = vi.fn<Navigator["sendBeacon"]>(() => true);
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { sendBeacon: beacon }));
  const open = vi.spyOn(XMLHttpRequest.prototype, "open");
  const logs = (["log", "info", "warn", "error", "debug"] as const).map(method =>
    vi.spyOn(console, method).mockImplementation(() => {}),
  );
  const pushState = vi.spyOn(history, "pushState");
  const replaceState = vi.spyOn(history, "replaceState");
  const url = window.location.href;
  const title = document.title;
  const state: unknown = history.state;

  return () => {
    expect(fetchMock).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    for (const log of logs) expect(log).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
    expect(window.location.href).toBe(url);
    expect(history.state).toBe(state);
    expect(document.title).toBe(title);
    expect(window.name).toBe("");
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    expect(document.cookie).toBe("");
    // Safari ignores autocomplete="off" on a field, only its form's counts.
    for (const field of document.querySelectorAll("input, textarea")) {
      if (field.getAttribute("aria-hidden") === "true") continue;
      expect(field.closest("form")?.getAttribute("autocomplete")).toBe("off");
      if (field.getAttribute("type") !== "file") {
        expect(field.getAttribute("spellcheck")).toBe("false");
      }
    }
  };
}
