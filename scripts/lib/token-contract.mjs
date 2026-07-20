const RAW_COLOR = /#[0-9a-f]{3,8}\b/i;
const NONCANONICAL_SHADOW = /\bshadow-(?!lift\b)(?:sm|md|lg|xl|2xl|\[[^\]]+\])/;
const SEMANTIC_ALPHA =
  /\b(?:bg|text|border|hover:bg|hover:text|hover:border)-(?:bg|surface|border|text|accent|success|warning|danger)(?:-[a-z-]+)?\/[0-9]+\b/;
const BARE_RADIUS = /(?:^|[\s"'])rounded(?=[\s"'])/;
const ARBITRARY_TYPE_SIZE = /\btext-\[[0-9.]+(?:px|rem|em)\]/;

export function inspectTokenLine({ file, line, lineNumber }) {
  const violations = [];
  const push = (rule) =>
    violations.push({ file, lineNumber, rule, excerpt: line.trim() });

  if (
    file !== "src/index.css" &&
    file !== "src/components/ambience/rainScene.ts" &&
    RAW_COLOR.test(line)
  )
    push("raw-color");
  if (NONCANONICAL_SHADOW.test(line)) push("shadow-vocabulary");
  if (SEMANTIC_ALPHA.test(line)) push("semantic-alpha");
  if (BARE_RADIUS.test(line)) push("bare-radius");
  if (ARBITRARY_TYPE_SIZE.test(line)) push("arbitrary-type-size");

  return violations;
}
