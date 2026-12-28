# BunkMate API on Oracle Cloud Always Free

Keep the React site on Vercel and the existing database on Supabase. Move only the Spring Boot API and Caddy. The VM can run between visits, but capacity varies and Oracle may reclaim idle instances. See [Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

## Before switching traffic

1. Verify the existing Supabase project is active and back it up. Spring uses Hibernate schema update on startup. Preserve the old VM and DNS record for rollback. Recover the existing configuration from your own secure storage. Never commit the environment file or paste credentials into issues.
2. In the OCI home region select an Always Free eligible VM.Standard.A1.Flex instance with Ubuntu 24.04 ARM, 1 OCPU, 4 GB RAM and the default boot volume within the free allowance. Verify the account's remaining allowance and estimated charge before creating anything. If capacity is unavailable, wait for a free slot. Avoid paid shapes and load balancers.
3. Use a public subnet with an internet gateway. Permit TCP 80 and 443 to Caddy in the network and host firewalls. Restrict SSH to your admin IP. Leave 8080 private. Install [Docker Engine and Compose v2](https://docs.docker.com/engine/install/ubuntu/) and enable Docker on boot.
4. After merging, run the following as the deployment user with Docker access. Use the release branch in place of main for staging against a separate test database.

~~~sh
git clone --branch main https://github.com/F0RREALTHO/BunkMate.git ~/BunkMate
cd ~/BunkMate/backend
umask 077
touch .env
chmod 600 .env
nano .env
~~~

Supply these keys in backend/.env. Use the original signing secret to keep existing valid sessions, the Supabase session pooler JDBC connection with TLS, and the exact Vercel origin without a trailing slash. Quote values containing dollar signs with single quotes.

~~~dotenv
SPRING_DATASOURCE_URL=
SPRING_DATASOURCE_USERNAME=
SPRING_DATASOURCE_PASSWORD=
APP_JWT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
FRONTEND_URL=
~~~

## Start and verify

~~~sh
docker compose config --quiet
docker compose up -d --build bunkmate-api
docker compose ps
curl -fsS --retry 20 --retry-delay 4 --retry-connrefused http://127.0.0.1:8080/health
~~~

Only after local health returns UP, point bunkmate-api.duckdns.org to the new public IP in DuckDNS. Remove any stale IPv6 record if the VM is IPv4 only. Start Caddy after DNS resolves.

~~~sh
docker compose up -d caddy
curl -fsS --retry 10 --retry-delay 5 https://bunkmate-api.duckdns.org/health
~~~

Verify Vercel has VITE_API_URL=https://bunkmate-api.duckdns.org/api and VITE_OAUTH_URL=https://bunkmate-api.duckdns.org/oauth2/authorization/google. If changed, rebuild the frontend. Check the Google OAuth redirect URI https://bunkmate-api.duckdns.org/login/oauth2/code/google. Test login, present, absent, undo and reload with a test subject. Health checks alone do not test the database. Confirm history and totals agree after reloading.

## Updates and recovery

For a restricted SSH firewall deploy manually from the VM with git pull --ff-only origin main and docker compose up -d --build from backend. Use docker compose logs --tail=80 bunkmate-api caddy for diagnosis. Keep logs private. Confirm DNS after a VM restart or address change.

Optional GitHub deployment requires a runner that can reach the VM over SSH. Keep SSH restricted. Set repository secrets API_HOST, API_USERNAME, API_SSH_KEY (dedicated deployment key) and API_KNOWN_HOSTS (a known_hosts entry verified through the VM console). Run Deploy API to VM on main first. Set API_AUTO_DEPLOY=true as a repository variable only after manual verification. Legacy GCP secrets are unused.

For rollback, stop the new API before restoring the previous DNS target to a healthy host. If the old VM is unavailable, check out the last working release on the replacement VM and rebuild. Retain Supabase data and Caddy volumes.
