# BUYORA — GitHub + Supabase starter

## Files
- `index.html` — customer storefront
- `admin.html` — private admin dashboard
- `style.css` — storefront styling
- `store.js` — storefront functionality
- `admin.js` — admin functionality
- `config.js` — Supabase URL and public key placeholders
- `assets/hero.png` — BUYORA hero banner
- `assets/logo.png` — BUYORA logo
- `supabase/schema.sql` — database, security policies, storage and checkout RPC

## GitHub upload
Upload the contents of this folder to the root of your GitHub repository. Keep the `assets` and `supabase` folders.

In GitHub repository Settings → Pages, publish from branch `main`, folder `/root`.

## Supabase connection later
1. Create a Supabase project.
2. Open `supabase/schema.sql` in this repository and copy all SQL into Supabase SQL Editor; run it.
3. Create a BUYORA customer account through the storefront after connecting the project.
4. In Supabase SQL Editor, promote your account to admin using the commented UPDATE statement at the bottom of `schema.sql`, replacing the email with your account email.
5. Copy the Project URL and public publishable/anon key into `config.js`.
6. In Supabase Authentication URL Configuration, add your GitHub Pages website URL to Site URL and Redirect URLs.

Only use the publishable/anon public key in `config.js`. Never expose the service_role key or secret key.

## Current limitations
- The storefront displays sample products until Supabase is connected.
- Checkout creates an order with payment status `pending`. It does not collect money yet.
- A payment provider (for example, a South African payment gateway) must be integrated and tested before accepting live payments.
- Delivery pricing, shipping provider, returns policy, legal pages, and customer support details must be finalised before launch.
- Supabase Row Level Security protects product administration and customer order access. Keep the SQL policies enabled.
