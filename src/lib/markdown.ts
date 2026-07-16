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
    return node.nodeName === "LI" && (
      node.getAttribute("data-checked") !== null ||
      node.parentElement?.dataset.type === "taskList" ||
      node.querySelector('input[type="checkbox"]') !== null
    );
  },
  replacement(content, node) {
    const checkbox = node.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const checked =
      node.getAttribute("data-checked") === "true" ||
      checkbox?.hasAttribute("checked") === true;
    return `- [${checked ? "x" : " "}] ${content.trim()}\n`;
  },
});

export function markdownToHtml(markdown: string): string {
  if (!markdown) return "<p></p>";
  return marked.parse(markdown, { async: false }) as string;
}

export function htmlToMarkdown(html: string): string {
  if (!html) return "";
  return turndownService.turndown(html);
}

export function sanitizePastedHtml(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("script, style, iframe, object, embed").forEach((node) => node.remove());
  document.body.querySelectorAll("*").forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      if (
        attribute.name === "style" ||
        attribute.name === "class" ||
        attribute.name === "id" ||
        attribute.name.toLocaleLowerCase().startsWith("on")
      ) {
        element.removeAttribute(attribute.name);
      }
    }
    if (element instanceof HTMLAnchorElement) {
      const href = element.getAttribute("href") ?? "";
      if (href && !/^(https?:|mailto:|#|\/)/i.test(href)) {
        element.removeAttribute("href");
      }
    }
  });
  return document.body.innerHTML;
}
