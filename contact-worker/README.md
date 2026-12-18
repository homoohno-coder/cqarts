# cqarts contact form sender

The Contact page form on cqarts.mymacguy.us runs as a **demo** until this Worker is deployed and two values are filled in at the top of the `contact-form-js` script in `design-study/index.html`. In demo mode it checks the fields and the human step, shows the thank-you, and sends nothing.

When it's live, the Worker:
- accepts requests only from `https://cqarts.mymacguy.us`
- verifies the Cloudflare Turnstile human check with Cloudflare
- limits and checks every field
- emails the message to `TO_EMAIL` through Cloudflare Email Routing

The studio address is only ever stored as a secret. It is never in this code or on the page.

## Turning it on (later, once the studio picks where messages go)

1. **Turn on Email Routing for mymacguy.us.** In the Cloudflare dashboard, open mymacguy.us, then Email, then Email Routing, and turn it on. Add the studio address as a **destination address** and click the verification link Cloudflare emails to it. Turning on Email Routing adds MX records to mymacguy.us. If that domain already receives mail somewhere else, use a subdomain instead and change `FROM_EMAIL` in `wrangler.toml` to match.
2. **Create the Turnstile widget.** In the Cloudflare dashboard, open Turnstile, click Add widget, give it a name such as `cqarts contact`, add the hostname `cqarts.mymacguy.us`, and choose Managed mode. Copy the **Site key** and the **Secret key**.
3. **Deploy the Worker** from this folder:
   ```
   cd contact-worker
   npx wrangler login
   npx wrangler secret put TO_EMAIL
   npx wrangler secret put TURNSTILE_SECRET
   npx wrangler deploy
   ```
   Paste the verified studio address when asked for TO_EMAIL, and the Turnstile secret key when asked for TURNSTILE_SECRET. The deploy creates `cqarts-contact.mymacguy.us`.
4. **Switch the page to live.** In `design-study/index.html`, set:
   ```
   endpoint: "https://cqarts-contact.mymacguy.us",
   turnstileSiteKey: "<the site key from step 2>"
   ```
   Commit and merge. GitHub Pages publishes it.

To send to a different address later, run `npx wrangler secret put TO_EMAIL` again. The new address must also be verified in Email Routing.
