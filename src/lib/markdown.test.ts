import { describe, expect, it } from "vitest";
import {
  htmlToMarkdown,
  markdownToHtml,
  sanitizePastedHtml,
} from "./markdown";

describe("Markdown conversion", () => {
  it("preserves writing structure through Markdown to HTML and back", () => {
    const markdown = [
      "# Title",
      "",
      "A paragraph with **bold**, *italic*, and [a link](https://example.com).",
      "",
      "> A quote",
      "",
      "1. First",
      "2. Second",
      "",
      "- [x] Done",
      "- [ ] Open",
      "",
      "```ts",
      "const answer = 42;",
      "```",
    ].join("\n");

    const roundTrip = htmlToMarkdown(markdownToHtml(markdown));

    expect(roundTrip).toContain("# Title");
    expect(roundTrip).toContain("**bold**");
    expect(roundTrip).toContain("*italic*");
    expect(roundTrip).toContain("[a link](https://example.com)");
    expect(roundTrip).toContain("> A quote");
    expect(roundTrip).toMatch(/1\.\s+First/);
    expect(roundTrip).toContain("[x] Done");
    expect(roundTrip).toContain("[ ] Open");
    expect(roundTrip).toContain("const answer = 42;");
  });

  it("removes pasted scripts and presentation attributes while keeping structure", () => {
    const html = [
      '<div class="WordSection" style="font-size: 30px" id="copy">',
      '<h2 style="color: red">Heading</h2>',
      '<p class="MsoNormal"><strong>Useful</strong> text</p>',
      '<a href="javascript:alert(1)" onclick="alert(2)">Unsafe link</a>',
      '<script>alert("bad")</script>',
      "</div>",
    ].join("");

    const clean = sanitizePastedHtml(html);

    expect(clean).toContain("<h2>Heading</h2>");
    expect(clean).toContain("<strong>Useful</strong>");
    expect(clean).not.toContain("script");
    expect(clean).not.toContain("style=");
    expect(clean).not.toContain("class=");
    expect(clean).not.toContain("id=");
    expect(clean).not.toContain("onclick=");
    expect(clean).not.toContain("javascript:");
  });

  it("maps GFM task lists to Tiptap taskList markup so checkbox state survives the editor", () => {
    const html = markdownToHtml("- [x] Done\n- [ ] Open");
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-type="taskItem"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('data-checked="false"');
  });

  it("leaves a plain bullet list unchanged", () => {
    const html = markdownToHtml("- one\n- two");
    expect(html).not.toContain('data-type="taskList"');
    expect(html).toContain("<li>one</li>");
  });
});
