// Test stubs for rendering the real AG Grid in jsdom. jsdom has no layout
// engine, so AG Grid's virtualization would render zero rows/columns; these
// stubs give every element a generous viewport and supply the observer APIs
// jsdom lacks. Only the Databases grid tests install them (jsdom
// environments are isolated per test file, so nothing leaks).
//
// Interaction behaviors that depend on real layout (single-click editing,
// drag, hover reveals) stay browser-verified — see the spec's testing
// decisions and the browser checklist in the tickets.
export function installAgGridTestStubs(): void {
  if (typeof globalThis.ResizeObserver === "undefined") {
    class ResizeObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver =
      ResizeObserverStub;
  }

  // AG Grid's docs recommend this polyfill for jsdom: some grid components
  // write innerText, which jsdom does not implement.
  if (!("innerText" in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, "innerText", {
      configurable: true,
      set(this: HTMLElement, value: string) {
        this.textContent = value;
      },
    });
  }

  const viewport = () => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 100000,
    bottom: 600,
    width: 100000,
    height: 600,
    toJSON: () => ({}),
  });

  const layout = 100000;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return layout;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get() {
      return 600;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get() {
      return layout;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get() {
      return 600;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", {
    configurable: true,
    get() {
      return viewport;
    },
  });
}
