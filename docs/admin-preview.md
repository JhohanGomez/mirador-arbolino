# Arbolino Admin — Preview

Read-only initial back office at /admin/. Do not enable payments or merge until reviewed.

## Activate access
1. Supabase Dashboard > Authentication > Users: create or invite the intended administrator and confirm email. Use a strong unique password and do not share it.
2. Copy the user's UUID (not the email). Cloudflare Pages > Settings > Variables and Secrets > Preview: add ARBOLINO_ADMIN_USER_ID with that UUID, and SUPABASE_PUBLISHABLE_KEY with the project's publishable API key. Existing SUPABASE_URL and SUPABASE_SECRET_KEY must be configured in Preview. Never commit secrets.
3. Redeploy Preview. Open /admin/ and log in. No self-registration is provided by this panel.
4. Verify logged-out GET /api/admin returns 401, an ordinary authenticated user is denied, the administrator can read the tables, logout clears access, and unauthenticated responses contain no customer data. Use a separate test database before testing with real guest data.

The API verifies the token with Supabase Auth and compares the returned user UUID on every request before reading the fixed tables. The admin API reads with the signed-in user's access token and the publishable key. Database SELECT policies are restricted to the designated administrator UUID. To change the administrator, update both the Cloudflare UUID and the database policies. The catalog service key stays separate. The short session cookie is Secure, HttpOnly and SameSite=Strict, with no browser storage or refresh token. Supabase rate limits apply to password authentication; add Cloudflare rate limiting and MFA before production. Read-only column grants and administrator-specific RLS policies are installed on the three existing tables. No anonymous grants or write policies are added. No writes, payment processing or automatic refunds are implemented. The panel shows up to 100 rows per table and reports total counts if available.

If the admin API returns 503, check SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and ARBOLINO_ADMIN_USER_ID in Preview. If the public accommodations API fails, inspect Cloudflare deployment and function logs separately.
