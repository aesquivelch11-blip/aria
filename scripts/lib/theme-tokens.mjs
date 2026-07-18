export const SEMANTIC_COLOR_TOKENS = Object.freeze([
  "bg",
  "surface",
  "surface-elevated",
  "border",
  "text",
  "text-secondary",
  "text-tertiary",
  "accent",
  "accent-hover",
  "accent-foreground",
  "success",
  "warning",
  "danger",
  "danger-foreground",
]);

export function readThemeTokens(css, theme) {
  const block = css.match(
    new RegExp(
      `:root\\[data-theme=["']${theme}["']\\][^{}]*\\{([\\s\\S]*?)\\}`,
    ),
  );

  if (!block) {
    throw new Error(`Missing theme block: ${theme}`);
  }

  return Object.fromEntries(
    [...block[1].matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+)\s*;/gi)].map(
      ([, name, value]) => [name, value.trim().toLowerCase()],
    ),
  );
}
