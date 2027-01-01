# saniwa-docs

Documentation site for [saniwa-lean](https://github.com/saniwa-auth/saniwa-lean), published at https://saniwa.kosui.me. A subpage at `/lyren/` covers [saniwa-lyren](https://github.com/saniwa-auth/saniwa-lyren). The pages are in Japanese, and their English versions are under `/en/`.

Development of the original [saniwa](https://github.com/iwasa-kosui/saniwa) has ended. Its successor is saniwa-lean. Using the original saniwa in production is not recommended.

## Contents

- `site/public`: the static files of the site. There is no build step.
- `site/wrangler.jsonc`: the Cloudflare Workers configuration.
- `tests`: checks on the links and element ids of the pages.

## Translations

The Japanese and English pages are separate HTML files. Update both in the same pull request. The tests compare their element ids, code excerpts and commands.

## Code excerpts

The code excerpts in the `/lyren/` and `/en/lyren/` pages are copied from saniwa-lyren. Each caption links to the source file at the commit it was copied from. When the source changes, update the excerpt and the link together.

## Origin

The site was first copied from `site/` of iwasa-kosui/saniwa at commit `5ccd9b4f364914717ed28a078c7bc45c65f04d19`, without its commit history. The explanation of OpenID Connect and the sequence diagram come from that version.

## Development

Node.js 24 or later and pnpm are required.

```sh
pnpm install
pnpm lint
pnpm test
```
