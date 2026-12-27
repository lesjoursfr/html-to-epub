import assert from "assert";
import ejs from "ejs";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { defaultAllowedAttributes, EPub } from "../src/index.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

describe("Package document", () => {
  it("marks only EPUB 3 chapters containing inline SVG in the manifest", async () => {
    const epub = new EPub(
      {
        title: "Charts",
        description: "Chapters with and without inline SVG",
        allowedAttributes: [...defaultAllowedAttributes, "xmlns", "width", "height"],
        content: [
          {
            title: "Map",
            data: '<p>Map</p><svg xmlns="http://www.w3.org/2000/svg"><rect width="8" height="4"/></svg>',
          },
          { title: "Text", data: "<p>&lt;svg&gt; is text</p><!-- <svg/> -->" },
          { title: "Image", data: '<img src="map.svg" alt="Map"/>' },
        ],
      },
      resolve(__dirname, "charts.epub")
    );

    const opf = await ejs.renderFile(resolve(__dirname, "../templates/epub3/content.opf.ejs"), epub);
    const svgItems = [...opf.matchAll(/<item [^>]*href="([^"]+)"[^>]*properties="svg"/g)].map((match) => match[1]);
    assert.deepStrictEqual(svgItems, [epub.content[0].href]);
  });

  it("declares SVG inside template content without processing inert media", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="3" cy="3" r="2"></circle></svg>';
    const nested = `<template><template>${svg}</template><img src="map.svg"></img></template>`;
    const epub = new EPub(
      {
        title: "Templates",
        description: "SVG in inert template content",
        content: [
          { title: "SVG template", data: `<template>${svg}</template>` },
          { title: "Nested template", data: nested },
          { title: "Text template", data: "<template><p>&lt;svg&gt;</p><!-- <svg/> --></template>" },
        ],
      },
      resolve(__dirname, "template-svg.epub")
    );

    assert.strictEqual(epub.content[1].data, nested);
    assert.strictEqual(epub.images.length, 0);
    const opf = await ejs.renderFile(resolve(__dirname, "../templates/epub3/content.opf.ejs"), epub);
    const svgItems = [...opf.matchAll(/<item [^>]*href="([^"]+)"[^>]*properties="svg"/g)].map((match) => match[1]);
    assert.deepStrictEqual(
      svgItems,
      epub.content.slice(0, 2).map((chapter) => chapter.href)
    );
  });

  for (const version of [2, 3]) {
    it(`only references manifest items from the spine of a v${version} book with a cover`, async () => {
      const epub = new EPub(
        {
          title: "Cover in the spine",
          description: "The cover page is referenced once.",
          cover: "cover.png",
          version,
          content: [
            { title: "Before", data: "<p>Before the table of contents</p>", beforeToc: true },
            { title: "Chapter", data: "<p>Text</p>" },
          ],
        },
        resolve(__dirname, "cover-spine.epub")
      );

      const opf = await ejs.renderFile(resolve(__dirname, `../templates/epub${version}/content.opf.ejs`), epub);
      const manifest = [...opf.matchAll(/<item id="([^"]+)"/g)].map((match) => match[1]);
      const spine = [...opf.matchAll(/<itemref idref="([^"]+)"/g)].map((match) => match[1]);
      assert.deepStrictEqual(spine, ["cover", "content_1_item_1", "toc", "content_2_item_2"]);
      for (const idref of spine) {
        assert(manifest.includes(idref), `spine item ${idref} is not in the manifest`);
      }
    });
  }
});
