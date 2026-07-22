import { describe, expect, it } from "vitest";
import { DARK_GLASS, LIGHT_GLASS, startRainGlass } from "./rainGlass";

describe("rainGlass", () => {
  it("returns null when WebGL2 is unavailable (jsdom has no webgl2 context)", () => {
    const canvas = document.createElement("canvas");
    const handle = startRainGlass(canvas, {
      imageUrl: "/ambience/rain-dark.webp",
      palette: DARK_GLASS,
    });
    expect(handle).toBeNull();
  });

  it("exports the exact DARK_GLASS values", () => {
    expect(DARK_GLASS).toEqual({
      tint: [0.72, 0.8, 0.76],
      tintStrength: 0.25,
    });
  });

  it("exports the exact LIGHT_GLASS values", () => {
    expect(LIGHT_GLASS).toEqual({
      tint: [0.93, 0.95, 0.93],
      tintStrength: 0.22,
    });
  });
});
