# The postbox

The small online service behind client booking (ADR-029). It holds a price list, free times and locked requests. It cannot read who a request is from.

- `postbox.ts`: all the rules. Plain Request/Response and SQLite, so it can move hosts.
- `alerts.ts`: tells her device that something has arrived, with no details in the message.
- `cloudflare.ts`, `wrangler.toml`, `schema.sql`: runs it on Cloudflare Workers with a D1 database.
- `serve.ts`, `node-store.ts`: runs it on an ordinary computer or server, and in tests.

## Try it here

    npm run test:booking     # a client and a nail tech, in real browsers
    npm run build            # afterwards, to build the normal app again

## Where it runs now

`https://no4nails-postbox.deathbyanyothername.workers.dev`, with its database fixed to the EU. The app finds it through `NEXT_PUBLIC_POSTBOX_URL`, set on the test site.

## Put another one online (Cloudflare)

Needs a Cloudflare account, and your own database id in `wrangler.toml`. From this folder:

    npx wrangler login
    npx wrangler d1 create no4nails-postbox --jurisdiction eu        # copy the id into wrangler.toml
    npx wrangler d1 execute no4nails-postbox --remote --file schema.sql
    npx wrangler secret put SETUP_CODE             # stops strangers opening their own pages on it
    npx wrangler secret put ALERTS_KEY             # optional: turns on alerts, see below
    npx wrangler deploy

Set `SITE` in `wrangler.toml` to the app's own address. `ALERTS_KEY` is a private signing key. Make one with this, paste the line it prints, and never commit it. Changing it later means every device must turn alerts on again:

    node -e "crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']).then(p=>crypto.subtle.exportKey('jwk',p.privateKey)).then(({x,y,d})=>console.log(JSON.stringify({x,y,d})))"

A daily clean-up at 03:17 UTC deletes requests a week after the visit date.

Then set `NEXT_PUBLIC_POSTBOX_URL` to the address it prints, where the app is built, and build the app again. Without that setting the app hides online booking completely.
