# Reddit automation setup

The GitHub Pages site is static. OAuth, encrypted Reddit-token storage, AI generation, and the daily scheduler run in a separate Cloudflare Worker. The Worker does not need the Vercel deployment for `0661619230.com`.

The implementation reuses the repository's MIT-licensed patterns. It is not a copy of the full Ecosystem application. The Reddit integration requests only `identity submit`; it does not request moderator permissions. Drafts use Cloudflare Workers AI model `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.

## 1. Deploy the Worker

From the repository root, authenticate Wrangler with your Cloudflare account and deploy the separate Reddit Worker:

```powershell
npx --yes wrangler@4.168.0 login
npm run reddit:deploy
```

Wrangler prints the public `workers.dev` URL. The Reddit OAuth callback is that exact origin plus `/oauth/callback`, for example:

```text
https://eco-reddit-automation.YOUR-CLOUDFLARE-SUBDOMAIN.workers.dev/oauth/callback
```

Do not use the GitHub Pages URL or the Cloudflare dashboard URL as the callback. The Worker cron runs every 15 minutes and checks the configured `Africa/Casablanca` local time.

## 2. Register the Reddit OAuth app

At [Reddit app preferences](https://www.reddit.com/prefs/apps/), create a **web app**. Set its redirect URI to the callback URL printed above. Then complete Reddit's separate API-use registration and terms steps. Reddit may require approval before API use; creating an app does not guarantee access.

## 3. Add Worker secrets

Generate two random values locally. Keep both private:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Use the first for `REDDIT_ADMIN_TOKEN` and the second for `REDDIT_ENCRYPTION_KEY`. Then add all four values as Cloudflare Worker secrets:

```powershell
npx --yes --package=wrangler@4.168.0 --package=@napi-rs/keyring@1.3.0 wrangler secret put REDDIT_CLIENT_ID --config wrangler.reddit.jsonc
npx --yes --package=wrangler@4.168.0 --package=@napi-rs/keyring@1.3.0 wrangler secret put REDDIT_CLIENT_SECRET --config wrangler.reddit.jsonc
npx --yes --package=wrangler@4.168.0 --package=@napi-rs/keyring@1.3.0 wrangler secret put REDDIT_ADMIN_TOKEN --config wrangler.reddit.jsonc
npx --yes --package=wrangler@4.168.0 --package=@napi-rs/keyring@1.3.0 wrangler secret put REDDIT_ENCRYPTION_KEY --config wrangler.reddit.jsonc
```

Wrangler prompts for each value. The encryption key must be generated and kept for the life of the stored Reddit connection; changing it requires reconnecting Reddit.

## 4. Configure the Pages frontend

In the GitHub repository settings, open **Settings → Secrets and variables → Actions → Variables** and add:

- Name: `VITE_REDDIT_WORKER_URL`
- Value: the Worker origin from step 1, with no trailing slash

Re-run the **Deploy GitHub Pages** workflow. Then open:

```text
https://simoouahbighalinoa.github.io/reddit-automation.html
```

Enter the admin token in the page and save it. It is held in that browser tab's session storage. Choose **Connect Reddit**, approve `identity` and `submit`, then set the subreddit, time, and prompt. Generate a preview first. Automatic posting starts only after you check the enable box and save.

The initial time is 09:00 in `Africa/Casablanca` (Beni Mellal). Choose only a subreddit where your account may post. The first automatic post is made at the next matching scheduled time, not immediately.

## Security and limits

- Never put Reddit credentials, the admin token, or the encryption key in Git, frontend variables, or chat.
- The admin token protects Worker settings and OAuth initiation. Anyone with it can control this single-account scheduler.
- Reddit API terms, access approval, subreddit rules, and rate limits apply. Cloudflare plan limits also apply; check current limits before relying on the free tier.
- The `0661619230.com` Vercel site is a separate frontend. Its origin is permitted by Worker CORS, but this repository's Pages workflow does not modify that site's UI. The Reddit page is hosted by GitHub Pages.
- The Worker generates text only. It does not create images or claim that a real 3D rendering exists.
- Cloudflare currently documents a 10,000-Neuron daily free allocation for Workers AI; usage above the free allocation requires a paid Workers plan. Check current Cloudflare pricing and model availability before enabling automation.
