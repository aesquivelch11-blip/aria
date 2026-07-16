import { beforeEach, describe, expect, it, vi } from "vitest";

describe("themeBootstrap", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("sets light theme from localStorage", async () => {
    localStorage.setItem("aria-theme", "light");
    vi.resetModules();
    await import("./themeBootstrap");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("defaults to dark when localStorage is absent or invalid", async () => {
    localStorage.removeItem("aria-theme");
    vi.resetModules();
    await import("./themeBootstrap");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
