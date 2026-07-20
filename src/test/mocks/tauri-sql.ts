import { vi } from "vitest";

export const mockSelect = vi.fn();
export const mockExecute = vi.fn();

vi.mock("@tauri-apps/plugin-sql", () => ({
  default: {
    load: vi
      .fn()
      .mockResolvedValue({ select: mockSelect, execute: mockExecute }),
  },
}));
