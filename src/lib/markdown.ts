import { marked } from "marked";
import TurndownService from "turndown";

const turndownService = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
});

turndownService.addRule("taskListItem", {
  filter(node) {
    return (
      node.nodeName === "LI" &&
      (node.getAttribute("data-checked") !== null ||
        node.parentElement?.dataset.type === "taskList" ||
        node.querySelector('input[type="checkbox"]') !== null)
    );
  },
  replacement(content, node) {
    const checkbox = node.querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    );
    const checked =
      node.getAttribute("data-checked") === "true" ||
      checkbox?.hasAttribute("checked") === true;
    return `- [${checked ? "x" : " "}] ${content.trim()}\n`;
  },
});

const ALLOWED_TAGS = new Set([
  "P",
  "BR",
  "H1",
  "H2",
  "H3",
  "STRONG",
  "EM",
  "S",
  "BLOCKQUOTE",
  "CODE",
  "PRE",
  "UL",
  "OL",
  "LI",
  "HR",
  "A",
  "LABEL",
  "INPUT",
  "SPAN",
  "DIV",
]);

export function isAllowedNoteUrl(value: string): boolean {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: deliberately rejecting control characters (e.g. embedded null/escape bytes) in untrusted note URLs.
  if (!value || /[\u0000-\u001F\u007F\s]/.test(value)) return false;
  if (value.startsWith("#")) return true;
  try {
    return ["https:", "http:", "mailto:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function sanitizeNoteHtml(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");
  for (const element of document.body.querySelectorAll("*")) {
    if (!ALLOWED_TAGS.has(element.tagName)) {
      element.replaceWith(...Array.from(element.childNodes));
      continue;
    }
    const href =
      element instanceof HTMLAnchorElement
        ? (element.getAttribute("href") ?? "")
        : "";
    const checkbox =
      element instanceof HTMLInputElement && element.type === "checkbox";
    const checked = checkbox && element.checked;
    const dataType = element.getAttribute("data-type");
    const dataChecked = element.getAttribute("data-checked");
    for (const attribute of Array.from(element.attributes))
      element.removeAttribute(attribute.name);
    if (element instanceof HTMLAnchorElement && isAllowedNoteUrl(href))
      element.setAttribute("href", href);
    if (element instanceof HTMLInputElement && checkbox) {
      element.setAttribute("type", "checkbox");
      if (checked) element.setAttribute("checked", "");
    }
    if (dataType) element.setAttribute("data-type", dataType);
    if (dataChecked) element.setAttribute("data-checked", dataChecked);
  }
  return document.body.innerHTML;
}

// marked emits GFM task lists as <ul><li><input type="checkbox"> text</li></ul>,
// which Tiptap's TaskList/TaskItem do not recognize. Rewrite pure checkbox lists
// into Tiptap's expected structure so checkbox state survives the editor round trip.
function upgradeTaskLists(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const ul of doc.querySelectorAll("ul")) {
    const items = Array.from(ul.children).filter((el) => el.tagName === "LI");
    if (items.length === 0) continue;
    const allTasks = items.every((li) =>
      li.querySelector('input[type="checkbox"]'),
    );
    if (!allTasks) continue;
    ul.setAttribute("data-type", "taskList");
    for (const li of items) {
      const box = li.querySelector('input[type="checkbox"]');
      const checked = box ? box.hasAttribute("checked") : false;
      if (box) box.remove();
      const body = li.innerHTML.trim();
      li.setAttribute("data-type", "taskItem");
      li.setAttribute("data-checked", checked ? "true" : "false");
      // ponytail: body is trusted — it was in marked's output already. Raw HTML in
      // markdown is a pre-existing design decision, not a new vector here.
      li.innerHTML = `<label><input type="checkbox"${checked ? " checked" : ""}><span></span></label><div>${body}</div>`;
    }
  }
  return doc.body.innerHTML;
}

export function markdownToHtml(markdown: string): string {
  return upgradeTaskLists(
    sanitizeNoteHtml(
      markdown
        ? (marked.parse(markdown, { async: false }) as string)
        : "<p></p>",
    ),
  );
}

export function htmlToMarkdown(html: string): string {
  if (!html) return "";
  return turndownService.turndown(html);
}

export function sanitizePastedHtml(html: string): string {
  return sanitizeNoteHtml(html);
}
