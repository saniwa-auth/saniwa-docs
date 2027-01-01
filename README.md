# saniwa-docs

Documentation site for [saniwa](https://github.com/iwasa-kosui/saniwa), published at https://saniwa.kosui.me.

Development of saniwa has ended. Its successor is [saniwa-lean](https://github.com/saniwa-auth/saniwa-lean). Using saniwa in production is not recommended.

## Contents

- `site/public`: the static files of the site. There is no build step.
- `site/wrangler.jsonc`: the Cloudflare Workers configuration.
- `tests`: checks on the links and element ids of the page.

## Origin

The site was copied from `site/` of iwasa-kosui/saniwa at commit `5ccd9b4f364914717ed28a078c7bc45c65f04d19`, without its commit history. The code excerpts in the page and `site/public/simulation.js`, which holds the data of the simulator, were generated or copied from saniwa at or before that commit. This repository does not contain the code that generates them.

## Development

Node.js 24 or later and pnpm are required.

```sh
pnpm install
pnpm lint
pnpm test
```
