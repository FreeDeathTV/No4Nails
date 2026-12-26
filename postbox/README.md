# The postbox

The small online service behind client booking (ADR-029). It holds a price list, free times and locked requests. It cannot read who a request is from.

- `postbox.ts`: all the rules. Plain Request/Response and SQLite, so it can move hosts.
- `cloudflare.ts`, `wrangler.toml`, `schema.sql`: runs it on Cloudflare Workers with a D1 database.
- `serve.ts`, `node-store.ts`: runs it on an ordinary computer or server, and in tests.

## Try it here

    npm run test:booking     # a client and a nail tech, in real browsers
    npm run build            # afterwards, to build the normal app again

## Put it online (Cloudflare)

Needs a Cloudflare account. From this folder:

    npx wrangler login
    npx wrangler d1 create no4nails-postbox        # copy the id into wrangler.toml
    npx wrangler d1 execute no4nails-postbox --remote --file schema.sql
    npx wrangler secret put SETUP_CODE             # stops strangers opening their own pages on it
    npx wrangler deploy

Then set `NEXT_PUBLIC_POSTBOX_URL` to the address it prints, where the app is built, and build the app again. Without that setting the app hides online booking completely.
