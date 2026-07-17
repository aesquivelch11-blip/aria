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

// marked emits GFM task lists as <ul><li><input type="checkbox"> text</li></ul>,
// which Tiptap's TaskList/TaskItem do not recognize. Rewrite pure checkbox lists
// into Tiptap's expected structure so checkbox state survives the editor round trip.
function upgradeTaskLists(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("ul").forEach((ul) => {
    const items = Array.from(ul.children).filter((el) => el.tagName === "LI");
    if (items.length === 0) return;
    const allTasks = items.every((li) => li.querySelector('input[type="checkbox"]'));
    if (!allTasks) return;
    ul.setAttribute("data-type", "taskList");
    items.forEach((li) => {
      const box = li.querySelector('input[type="checkbox"]');
      const checked = box ? box.hasAttribute("checked") : false;
      if (box) box.remove();
      const body = li.innerHTML.trim();
      li.setAttribute("data-type", "taskItem");
      li.setAttribute("data-checked", checked ? "true" : "false");
      // ponytail: body is trusted — it was in marked's output already. Raw HTML in
      // markdown is a pre-existing design decision, not a new vector here.
      li.innerHTML =
        `<label><input type="checkbox"${checked ? " checked" : ""}><span></span></label><div>${body}</div>`;
    });
  });
  return doc.body.innerHTML;
}

export function markdownToHtml(markdown: string): string {
  if (!markdown) return "<p></p>";
  const html = marked.parse(markdown, { async: false }) as string;
  return upgradeTaskLists(html);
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
