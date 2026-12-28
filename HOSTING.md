# BunkMate production hosting

The React site runs on Vercel (project frontend). The Java 21 API runs in Docker on Render (bunkmate-api). Supabase hosts the existing bunkmate-db PostgreSQL database.

## Render Free

Use the existing service linked to F0RREALTHO/BunkMate, branch main, root backend, Dockerfile ./Dockerfile and health check /health. Push backend changes to main to deploy. The optional VM workflow is separate and should remain disabled.

Keep database and Google credentials in Render environment variables. Never commit them. Set SPRING_DATASOURCE_URL to the existing Supabase session pooler JDBC URL with TLS, SPRING_DATASOURCE_USERNAME, SPRING_DATASOURCE_PASSWORD, APP_JWT_SECRET, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Set FRONTEND_URL to https://bunkkmate.vercel.app without a trailing slash. Preserve the JWT signing key for existing sessions. Spring uses Hibernate schema updates on startup, so back up the database before schema changes.

## Routing

- Register https://bunkmate-api.onrender.com/login/oauth2/code/google with the Google web client. Set SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_GOOGLE_REDIRECT_URI to that exact HTTPS callback in Render so proxy forwarding cannot change the registered URI.
- Set VITE_API_URL to https://bunkmate-api.onrender.com/api in Vercel production. The Google authorization endpoint is derived from the API origin; the old VITE_OAUTH_URL variable is no longer used. Rebuild after changing values. The retired bunkmate-api.duckdns.org hostname is automatically migrated to the Render API by the client; replace stale Vercel environment variables with the canonical Render URL when managing the project.
- Test login, mark and undo with a test subject. Reload to verify persistence. Revert to the last healthy deployment if a release fails.

## Monitoring

UptimeRobot can check https://bunkmate-api.onrender.com/health every five minutes. A successful response confirms the API process is responding. Check Supabase separately if data requests fail. If the database is paused, resume it before redeploying the API. Review Render logs for startup failures and check workspace usage. The 750 free instance hours per month are shared by running free services. Monitoring cannot guarantee uptime or prevent quota exhaustion.
