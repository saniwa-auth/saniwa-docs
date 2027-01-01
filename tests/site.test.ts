import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(new URL("../site/public/index.html", import.meta.url), "utf8");

const attribute = (attributes: string, name: string): string | undefined =>
  new RegExp(`(?:^|\\s)${name}="([^"]*)"`, "u").exec(attributes)?.[1];

const preBlocks = (html: string): readonly { readonly source: string | undefined }[] =>
  [...html.matchAll(/<pre\b([^>]*)>[\s\S]*?<\/pre>/gu)].map(([, attributes = ""]) => ({ source: attribute(attributes, "data-source") }));

const valuesOf = (name: string): readonly string[] =>
  [...page.matchAll(new RegExp(`<[a-z][^>]*?\\s${name}="([^"]*)"`, "gu"))].map(([, value = ""]) => value);

describe("公開ドキュメントページ", () => {
  it("figure.excerpt の pre は、すべて data-source を持つ", () => {
    const figures = [...page.matchAll(/<figure class="excerpt">([\s\S]*?)<\/figure>/gu)].map(([, inner = ""]) => preBlocks(inner));
    expect(figures.length).toBeGreaterThan(0);
    expect(figures.filter((blocks) => blocks.length === 0 || blocks.some(({ source }) => source === undefined))).toEqual([]);
  });

  it("ページ内リンクと aria-controls の参照先が存在し、id は重複しない", () => {
    const ids = valuesOf("id");
    const anchors = valuesOf("href").filter((href) => href.startsWith("#")).map((href) => href.slice(1));
    const controlled = valuesOf("aria-controls").flatMap((value) => value.split(/\s+/u));
    expect(anchors.length).toBeGreaterThan(0);
    expect(controlled.length).toBeGreaterThan(0);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    expect([...anchors, ...controlled].filter((target) => !ids.includes(target))).toEqual([]);
  });
});
