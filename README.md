# saniwa-docs

Documentation site for [saniwa-lyren](https://github.com/saniwa-auth/saniwa-lyren), published at https://saniwa.kosui.me. A subpage at `/lean/` covers [saniwa-lean](https://github.com/saniwa-auth/saniwa-lean). The pages are in English, and their Japanese versions are under `/ja/`.

Development of the original [saniwa](https://github.com/iwasa-kosui/saniwa) has ended. Its successor is saniwa-lean. Using the original saniwa in production is not recommended.

## Contents

- `site/public`: the static files of the site. There is no build step.
- `site/public/_redirects`: the redirects from `/lyren/` and `/ja/lyren/`, where the saniwa-lyren pages were published before, to the top pages.
- `site/wrangler.jsonc`: the Cloudflare Workers configuration.
- `tests`: checks on the links, redirects and element ids of the pages.

## Translations

The Japanese and English pages are separate HTML files. Update both in the same pull request. The tests compare their element ids, code excerpts and commands. The blocks between `<!-- shared:name -->` and `<!-- /shared:name -->` comments appear in both the saniwa-lean and saniwa-lyren pages, so edit them on both pages at the same time.

## Origin

The site was first copied from `site/` of iwasa-kosui/saniwa at commit `5ccd9b4f364914717ed28a078c7bc45c65f04d19`, without its commit history. The explanation of OpenID Connect and the sequence diagram come from that version.

## Development

Node.js 24 or later and pnpm are required.

```sh
pnpm install
pnpm lint
pnpm test
```
