import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const root = new URL("../site/public/", import.meta.url);
const translations = [["/ja/", "/"], ["/ja/lean/", "/lean/"]] as const;
const paths = translations.flat();
const pageAt = (path: string): string => readFileSync(new URL(`.${path}index.html`, root), "utf8");

const attribute = (attributes: string, name: string): string | undefined =>
  new RegExp(`(?:^|\\s)${name}="([^"]*)"`, "u").exec(attributes)?.[1];

const preBlocks = (html: string): readonly { readonly source: string | undefined }[] =>
  [...html.matchAll(/<pre\b([^>]*)>[\s\S]*?<\/pre>/gu)].map(([, attributes = ""]) => ({ source: attribute(attributes, "data-source") }));

const valuesOf = (page: string, name: string): readonly string[] =>
  [...page.matchAll(new RegExp(`<[a-z][^>]*?\\s${name}="([^"]*)"`, "gu"))].map(([, value = ""]) => value);

const missingTargets = (page: string): readonly string[] =>
  [...valuesOf(page, "href"), ...valuesOf(page, "src")]
    .filter((target) => target.startsWith("/"))
    .filter((target) => {
      const [file = "", id] = target.split("#");
      if (!file.endsWith("/")) return !existsSync(new URL(`.${file}`, root));
      return !existsSync(new URL(`.${file}index.html`, root)) || (id !== undefined && !valuesOf(pageAt(file), "id").includes(id));
    });

describe.each(paths)("公開ドキュメントページ %s", (path) => {
  const page = pageAt(path);

  it("figure.excerpt の pre は、すべて data-source を持つ", () => {
    const figures = [...page.matchAll(/<figure class="excerpt">([\s\S]*?)<\/figure>/gu)].map(([, inner = ""]) => preBlocks(inner));
    expect(figures.filter((blocks) => blocks.length === 0 || blocks.some(({ source }) => source === undefined))).toEqual([]);
  });

  it("ページ内リンクと aria-controls の参照先が存在し、id は重複しない", () => {
    const ids = valuesOf(page, "id");
    const anchors = valuesOf(page, "href").filter((href) => href.startsWith("#")).map((href) => href.slice(1));
    const controlled = valuesOf(page, "aria-controls").flatMap((value) => value.split(/\s+/u));
    expect(anchors.length).toBeGreaterThan(0);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    expect([...anchors, ...controlled].filter((target) => !ids.includes(target))).toEqual([]);
  });

  it("サイト内のページとファイルへのリンク先が存在する", () => {
    expect(missingTargets(page)).toEqual([]);
  });

  it("canonical と og:url がページの URL と一致する", () => {
    const url = `https://saniwa.kosui.me${path}`;
    expect(/<link rel="canonical" href="([^"]*)">/u.exec(page)?.[1]).toBe(url);
    expect(/<meta property="og:url" content="([^"]*)">/u.exec(page)?.[1]).toBe(url);
  });

  it("ナビゲーションの現在のページが、自身を指す", () => {
    expect([...page.matchAll(/<a href="([^"]*)" aria-current="page">/gu)].map(([, href]) => href)).toEqual([path]);
  });
});

describe.each(["404.html", "ja/404.html"])("%s", (file) => {
  it("サイト内のページとファイルへのリンク先が存在する", () => {
    expect(missingTargets(readFileSync(new URL(file, root), "utf8"))).toEqual([]);
  });
});

const redirects = readFileSync(new URL("_redirects", root), "utf8")
  .split("\n")
  .filter((line) => line !== "")
  .map((line) => line.split(" "));

// 移動前の /lyren/ の目次にあったアンカー
const movedAnchors = ["overview", "concept", "rules", "reasons", "mechanism", "limits", "run", "basics", "standards"];

describe("移動したページの転送", () => {
  it("以前の saniwa-lyren の URL を、末尾のスラッシュの有無によらず新しいトップへ恒久的に転送する", () => {
    expect(redirects).toEqual([
      ["/lyren", "/", "301"],
      ["/lyren/", "/", "301"],
      ["/ja/lyren", "/ja/", "301"],
      ["/ja/lyren/", "/ja/", "301"],
    ]);
  });

  it.each(redirects)("%s の転送先 %s があり、以前のアンカーも残る", (source, destination) => {
    expect(existsSync(new URL(`.${source.replace(/\/$/u, "")}/index.html`, root))).toBe(false);
    const ids = valuesOf(pageAt(destination ?? ""), "id");
    expect(movedAnchors.filter((anchor) => !ids.includes(anchor))).toEqual([]);
  });
});

const sharedNames = ["purpose", "basics", "standards"] as const;
const sharedBlock = (page: string, name: string): string | undefined =>
  new RegExp(`<!-- shared:${name} -->([\\s\\S]*?)<!-- /shared:${name} -->`, "u").exec(page)?.[1];

describe.each([["/ja/lean/", "/ja/"], ["/lean/", "/"]] as const)("Lean 版 %s と Lyren 版 %s", (lean, lyren) => {
  it.each(sharedNames)("共通部分 %s が両方の版にあり、中身が一致する", (name) => {
    const block = sharedBlock(pageAt(lean), name);
    expect(block?.trim()).toBeTruthy();
    expect(sharedBlock(pageAt(lyren), name)).toBe(block);
  });
});

describe.each(translations)("日本語版 %s と英語版 %s", (japanese, english) => {
  const pages = [pageAt(japanese), pageAt(english)] as const;

  it("同じ id、抜粋、コマンドを持つ", () => {
    const [ja, en] = pages.map((page) => ({ ids: valuesOf(page, "id"), code: [...page.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gu)].map(([, inner = ""]) => inner) }));
    expect(en).toEqual(ja);
  });

  it("lang が正しく、相互にリンクする", () => {
    expect(pages.map((page) => /<html lang="([^"]*)">/u.exec(page)?.[1])).toEqual(["ja", "en"]);
    expect(valuesOf(pages[0], "href")).toContain(english);
    expect(valuesOf(pages[1], "href")).toContain(japanese);
  });

  it("hreflang が両方の版を指し、既定は英語版にする", () => {
    const expected = [["en", english], ["ja", japanese], ["x-default", english]].map(([lang, path]) => [lang, `https://saniwa.kosui.me${path}`]);
    for (const page of pages) {
      expect([...page.matchAll(/<link rel="alternate" hreflang="([^"]*)" href="([^"]*)">/gu)].map(([, lang, href]) => [lang, href])).toEqual(expected);
    }
  });
});
