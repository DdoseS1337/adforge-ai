# Data platform, storage, tenancy, messaging, auth, hosting and cost baseline

Checked 2026-12-28. **[P]** = primary page opened (through a page-reading tool, so re-open the link before signing a contract on a number). **[S]** = secondary source or search summary. **[U]** = my inference or an unverified assumption. Prices exclude VAT. €1 = $1.0695, 24 Dec 2026 [P](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html).

## 1. Key findings that change architecture decisions

1. **Start on PostgreSQL 18, not 19.** 19.0 shipped on 2026-11-19 [P](https://www.postgresql.org/support/versioning/) and its first fix release is planned for 2027-02-11 [P](https://www.postgresql.org/developer/roadmap/). Version 18 already has async I/O, `uuidv7()` and `WITHOUT OVERLAPS` temporal keys [P](https://www.postgresql.org/docs/18/release-18.html). SQL/PGQ graph queries were reverted before 19 shipped [S](https://neon.com/postgresql/postgresql-19-new-features), and the final notes do not list them [P](https://www.postgresql.org/docs/current/release-19.html). Query lineage with recursive CTEs.
2. **MinIO is finished as an open-source default.** The repository was archived on 2026-04-25, is marked "no longer maintained", and community binaries stopped [P](https://github.com/minio/minio). Use SeaweedFS locally and managed object storage in the cloud.
3. **Cloudflare R2 gets 23% dearer.** Standard storage goes from $0.015 to $0.0185/GB-month on 2027-01-01, and on 2027-03-15 for existing pay-as-you-go accounts [P](https://developers.cloudflare.com/r2/pricing/). Free egress still makes it the best MVP choice, but not for bulk cold data.
4. **Hetzner is no longer an automatic answer.** After rises in April [P](https://www.hetzner.com/pressroom/statement-price-adjustment) and June 2026 [S](https://northflank.com/blog/hetzner-cloud-server-price-increases), Helsinki CPX/CCX prices were cut 15% on 10 November [P](https://www.hetzner.com/pressroom/price-reduction-cloud-servers-in-helsinki-now-15-percent-cheaper/). The cheap CX/CAX lines show "Currently not available" [P](https://www.hetzner.com/cloud/). Dedicated hardware now wins: 64 GB RAM costs €99 as an AX42 [P](https://www.hetzner.com/_resources/app/data/app/live_data_finder.md) and €234.99 as a CCX43 [P](https://www.hetzner.com/cloud/general-purpose/).
5. **Postgres is enough for ad metrics at 50 tenants.** My estimate is 237M rows and about 47 GB a year (section 2.3) [U]. The hard part is that platforms restate the last 7–28 days, not the row count.
6. **RLS is the second wall, not the only one.** Table owners, superusers and `BYPASSRLS` roles skip it, and foreign-key checks always do [P](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).
7. **No message broker in the MVP.** A Postgres-backed workflow library needs "no infrastructure required besides Postgres" [P](https://docs.dbos.dev/architecture). Add a transactional outbox and stop there.
8. **ORM timing is awkward.** Prisma 8 had its first stable release on 22 December 2026 [P](https://github.com/prisma/prisma/releases). Drizzle 1.0 is still a release candidate; 0.45.4 is stable [P](https://github.com/drizzle-team/drizzle-orm/releases).
9. **Data tools are consolidating.** Fivetran and dbt Labs merged [P](https://www.getdbt.com/blog/fivetran-and-dbt-are-one-company-now-here-s-what-that-means), SQLMesh moved to the Linux Foundation [P](https://www.linuxfoundation.org/press/linux-foundation-welcomes-sqlmesh-project), and Prefect is buying Dagster [P](https://dagster.io/dagster-customer-faq). For 3–5 connectors, use a library (dlt), not a platform.
10. **Better Auth fits, but needs patch discipline.** One advisory database lists 18 advisories in 2026, two of them critical [S](https://advisories.gitlab.com/pkg/npm/better-auth/).
11. **A Ukrainian entity cannot use Stripe directly.** Ukraine is absent from Stripe's country list [P](https://stripe.com/global) and from its merchant-of-record product [P](https://docs.stripe.com/payments/managed-payments/eligibility.md). Lemon Squeezy closes on 2027-03-31 and takes no new sign-ups [P](https://www.lemonsqueezy.com/blog/2026-update). Paddle is the workable international route.
12. **Supply-chain risk hits this exact stack.** LiteLLM 1.82.7 and 1.82.8 on PyPI stole cloud and Kubernetes credentials [P](https://osv.dev/vulnerability/PYSEC-2026-2). An AI gateway holds every provider key, so pin it and delay upgrades.

## 2. Component choices

### 2.1 Data, storage, messaging

| Component | Recommended | Licence / status | Alternative | Switch when | Price | Source |
|---|---|---|---|---|---|---|
| Database | PostgreSQL 18.7 | Supported to Nov 2030 | 19 after 19.1 | Host, backup tool and extensions all support 19 | Section 3 | [P](https://www.postgresql.org/support/versioning/) |
| Vectors | pgvector 1.0.0 | Images for PG 15–19 | Qdrant | Filtered recall or latency fails your eval | Free | [P](https://github.com/pgvector/pgvector) |
| TypeScript data access | Drizzle 0.45.x | Apache-2.0; core team employed by PlanetScale since March 2026 [P](https://orm.drizzle.team/docs/sustainability) | Prisma 8, Kysely 0.29, MikroORM 7.2 | Prisma 8 has 2–3 months of patches | Free | [P](https://github.com/drizzle-team/drizzle-orm) |
| Dashboards at scale | Postgres rollups | — | ClickHouse (Apache-2.0 [P](https://github.com/ClickHouse/ClickHouse)); pg_duckdb (MIT [P](https://github.com/duckdb/pg_duckdb)) | See 2.3 | Cloud Basic about $160/month always on (us-east-1); scales to zero | [P](https://clickhouse.com/pricing) |
| Offline analytics | DuckDB 2.0.1 LTS + Parquet; Polars 2.2 in Python workers [P](https://github.com/pola-rs/polars/releases) | Current LTS | ClickHouse | Data no longer fits one machine | Free | [P](https://duckdb.org/release_calendar) |
| Dataset snapshots | DuckLake 1.1 | MIT; production-ready since 1.0; Postgres catalog; time travel | lakeFS, DVC | Several people branch datasets | Free | [P](https://ducklake.select/) |
| Object storage, cloud | Cloudflare R2 | — | B2, Hetzner, S3 | Section 2.4 | $0.0185/GB-month | [P](https://developers.cloudflare.com/r2/pricing/) |
| Object storage, local | SeaweedFS 4.59 (`weed mini`) | Apache-2.0; versioning, object lock, lifecycle | RustFS 1.1.0, Garage | — | Free | [P](https://github.com/seaweedfs/seaweedfs) |
| Cache | Valkey 9.2.2 | BSD-3 [P](https://github.com/valkey-io/valkey); security release 9 Dec 2026 | Redis 8 (RSALv2, SSPLv1 or AGPLv3 [P](https://redis.io/legal/licenses/)) | You need Redis-only modules | Free | [P](https://github.com/valkey-io/valkey/releases) |
| Messaging | Outbox table + workflow engine | — | NATS JetStream 2.15 [P](https://github.com/nats-io/nats-server/releases): Apache-2.0 under CNCF | A third independent consumer, or cross-service replay | Free | [P](https://www.cncf.io/announcements/2025/05/01/cncf-and-synadia-align-on-securing-the-future-of-the-nats-io-project/) |
| Postgres backup | pgBackRest 2.60.2 | Active again after an April 2026 maintenance scare [S](https://www.percona.com/blog/keeping-pgbackrest-open-healthy-and-community-driven/) | WAL-G, Barman | Sponsorship lapses again | Free | [P](https://github.com/pgbackrest/pgbackrest) |

Notes:

- **RustFS** had a hard-coded gRPC token rated 9.8 (CVE-2025-68926) and further hard-coded secrets fixed only in the 1.0 betas [S](https://osv.dev/vulnerability/CVE-2025-68926). Development use only for now.
- **Garage** has no versioning, object lock or bucket policies [P](https://garagehq.deuxfleurs.fr/documentation/reference-manual/s3-compatibility/).
- **Redpanda** Community Edition now has its own licence, capped at 50 cores across the organisation from version 26.3 [P](https://docs.redpanda.com/current/get-started/licensing/overview). Neither it nor Kafka is justified here.
- **TimescaleDB**'s Timescale License allows embedding in a "value added" product but not database-as-a-service [P](https://github.com/timescale/timescaledb/blob/main/tsl/LICENSE-TIMESCALE). It is a middle step if you self-host Postgres.

### 2.2 PostgreSQL multi-tenancy practice

Use one shared schema with `org_id` on every tenant table. Put brands or ad accounts below the organisation as `workspace_id`, checked in application code. RLS then guards the boundary that must never leak.

- **Roles.** Migrations run as the owner. The app connects as a non-owner role without `BYPASSRLS`, and tables use `FORCE ROW LEVEL SECURITY`. Prisma 8 leaves roles, grants and `FORCE` outside its schema contract [P](https://www.prisma.io/docs/orm/contract-authoring/advanced-postgresql), so SQL migrations must own them whichever ORM you pick. SQL-first migrations also suit the Python workers.
- **Tenant context.** Call `set_config('app.org_id', …, true)` inside each transaction; `true` limits it to that transaction [P](https://www.postgresql.org/docs/current/functions-admin.html). Session `SET`, `LISTEN` and session advisory locks do not work in PgBouncer transaction mode [P](https://www.pgbouncer.org/features.html). Wrap this in one helper and forbid queries outside it.
- **Unset context must fail closed.** Test that a missing setting returns zero rows [U].
- **Speed.** Lead indexes with `org_id`, wrap function calls in a sub-select, and still add an explicit tenant filter. Supabase measured 171 ms falling below 0.1 ms with an index, and 11,000 ms falling to 7 ms with wrapping, on 100K rows [P](https://supabase.com/docs/guides/troubleshooting/rls-performance-and-best-practices-Z5Jjwv).
- **Uniqueness leaks.** Constraint checks bypass RLS, so make unique keys include `org_id`; otherwise a conflict error reveals another tenant's value.
- **Vectors.** In a shared approximate index, one tenant's vectors affect others' recall and speed; pgvector's docs suggest list partitioning by tenant [P](https://github.com/pgvector/pgvector).
- **Views** need `security_invoker`; Drizzle can declare policies and this option [P](https://orm.drizzle.team/docs/rls).

### 2.3 Ad-metric volumes

Assumed rows per ad per day [U]: 1 total + 12 age×gender + 10 placement + 3 country = **26**. Hourly data adds 24. Assumed row cost is 200 bytes: a 23-byte header and 4-byte pointer [P](https://www.postgresql.org/docs/current/storage-page-layout.html), about 113 bytes of keys and metrics, and about 60 bytes of index.

| Scenario | Rows/day | Rows/year | GB/year |
|---|---|---|---|
| 5 tenants × 200 active ads × 26 | 26,000 | 9.5M | 1.9 |
| 50 tenants × 500 ads × 26 | 650,000 | 237M | 47 |
| 50 × 500 × 50 (with hourly) | 1,250,000 | 456M | 91 |

**Restatement is the real load.** dlt re-reads 7 days by default [P](https://dlthub.com/docs/dlt-ecosystem/verified-sources/facebook_ads); Airbyte allows up to 28 [P](https://docs.airbyte.com/integrations/sources/facebook-marketing). At 50 tenants that is 650,000 × 7 = 4.6M to 650,000 × 28 = 18.2M rewritten rows a day. Therefore:

- Keep each raw API response as Parquet in object storage, never overwritten.
- Partition the metrics table by month and replace whole account-days instead of updating rows. Postgres suggests partitioning once a table exceeds server memory [P](https://www.postgresql.org/docs/current/ddl-partitioning.html); do it early here because replacement and retention need it [U].
- Record `fetched_at`. Without it, a training set silently mixes preliminary and final conversions.
- Backfill early: Insights tables reach back 37 months [P](https://docs.airbyte.com/integrations/sources/facebook-marketing), hourly breakdowns only 13 [P](https://developers.facebook.com/docs/marketing-api/insights/breakdowns/).

**Add ClickHouse** when the table passes roughly 500M rows, when dashboards stay above 1–2 s at p95 after rollups, or when customers need free-form slicing [U].

### 2.4 Object storage

Example: 6.75 TB stored and 10 TB downloaded a month.

| Provider | Storage per TB-month | Egress | Versioning / object lock | Example |
|---|---|---|---|---|
| Cloudflare R2 [P](https://developers.cloudflare.com/r2/pricing/) | $18.50 | Free | Neither via S3 API [P](https://developers.cloudflare.com/r2/api/s3/api/); has bucket locks [P](https://developers.cloudflare.com/r2/buckets/bucket-locks/) | $124.69 |
| Backblaze B2 [P](https://www.backblaze.com/cloud-storage/pricing) | $6.95 | Free to 3× stored, then $0.01/GB | Not checked | $46.91 |
| Hetzner [P](https://www.hetzner.com/storage/object-storage/) | €6.49 for the first TB, then €6.47 | 1 TB included, then €1/TB | Both | €52.71 ($56.37) |
| AWS S3 Frankfurt | about $24.50 [S](https://www.impossiblecloud.com/magazine/cheapest-s3-storage-vs-aws-europe-2026) | $0.09/GB after 100 GB [P](https://aws.amazon.com/s3/pricing/) | Both [U] | $165.38 + $891 |

**Asset flow.** The browser uploads with a presigned PUT to a staging prefix. A worker checks size, type and SHA-256, then writes to an immutable key derived from the hash, using `If-None-Match` so nothing is overwritten. Lock the immutable prefix and expire staging by lifecycle rule. Hash within a tenant's prefix, not globally; cross-tenant deduplication reveals that someone else has the file and complicates deletion [U].

R2 limits to design around: presigned URLs last at most 7 days, do not work on custom domains, and do not support POST forms [P](https://developers.cloudflare.com/r2/api/s3/presigned-urls/). Move datasets and cold assets to B2 or Hetzner at about 5 TB, where the gap to B2 reaches $58 a month [U].

### 2.5 Messaging minimum

Write the state change and an outbox row in one transaction. A dispatcher reads rows with `SKIP LOCKED`, which the Postgres docs describe for queue-like tables [P](https://www.postgresql.org/docs/current/sql-select.html), and starts a workflow. Each event carries an event ID, tenant ID, schema version and idempotency key. DBOS quotes about 1,000 workflows or steps per second per Postgres vCPU as a rule of thumb [P](https://docs.dbos.dev/architecture), far above this workload.

Keep one queueing system. If the chosen workflow engine has queues and rate limits, drop BullMQ. If you keep BullMQ, its docs accept Valkey but require `maxmemory-policy=noeviction` [P](https://docs.bullmq.io/guide/connections), so it cannot share an instance with an evicting cache.

### 2.6 Integration, identity, operations

| Component | Recommended | Licence / status | Alternative | Switch when | Price | Source |
|---|---|---|---|---|---|---|
| Ad connectors | dlt inside your Python worker | Apache-2.0 | Airbyte | More than 10 sources, or non-developers add them | Free | [P](https://github.com/dlt-hub/verified-sources) |
| Transformations | SQL views and rollup jobs | — | dbt OSS v2 (Apache-2.0, GA Sept 2026) | About 20 interdependent models | Free | [P](https://docs.getdbt.com/blog/comparing-dbt-and-dbt-oss) |
| Data orchestration | The product's workflow engine | — | Dagster, Prefect | A data team appears | Dagster+ Solo $10 + $0.04/credit [S](https://support.dagster.io/articles/3171123463-dagster-solo-and-starter-pricing-updates-may-2026) | [P](https://dagster.io/dagster-customer-faq) |
| Login, organisations | Better Auth 1.7.32 | MIT | Clerk, WorkOS AuthKit (free to 1M users) | You cannot patch within days | Free | [P](https://github.com/better-auth/better-auth) |
| Enterprise SSO | Better Auth SSO plugin (OIDC, SAML) [P](https://www.better-auth.com/docs/plugins/sso) | MIT; customer self-service setup is a paid service | WorkOS; Keycloak or Zitadel (AGPL-3.0 [P](https://github.com/zitadel/zitadel)) for on-premises | First customer demanding SCIM or a security review | WorkOS $125 per connection; Clerk $75 [P](https://clerk.com/pricing) | [P](https://workos.com/pricing) |
| Permissions | Roles in Postgres + CASL | — | OpenFGA (Apache-2.0); Cedar | Agencies share single assets with client organisations | Free | [P](https://github.com/openfga/openfga) |
| Token encryption | Envelope encryption with AWS KMS | — | OpenBao (MPL-2.0 [P](https://github.com/openbao/openbao)) | On-premises deployment | $1/key + $0.03 per 10K calls | [P](https://aws.amazon.com/kms/pricing/) |
| Infrastructure code | OpenTofu 1.13 | MPL-2.0 | Pulumi | You want TypeScript for infrastructure | Free | [P](https://github.com/opentofu/opentofu) |
| Deployment | Kamal 2.13 | MIT | Coolify 4.7 (Apache-2.0 [P](https://github.com/coollabsio/coolify)); Dokploy, with SSO and audit logs paid [P](https://github.com/Dokploy/dokploy) | You want a web console | Free | [P](https://github.com/basecamp/kamal) |
| Kubernetes | None | — | k3s, then managed | Over 3–4 nodes, GPU autoscaling, or a customer needs Helm | EKS $0.10/h = $73/month before nodes | [P](https://aws.amazon.com/eks/pricing/) |
| Experiment tracking | MLflow 3.19, when training starts | Active | W&B, now sold as CoreWeave Forge, from $60/month [P](https://www.coreweave.com/forge-pricing) | Many collaborators | Free | [P](https://github.com/mlflow/mlflow/releases) |
| International billing | Paddle | Merchant of record | Creem | — | 5% + $0.50 | [P](https://www.paddle.com/pricing) |

**Connector quality.** dlt's Meta source is a good base: ads, creatives and insights with a refresh window [P](https://dlthub.com/docs/dlt-ecosystem/verified-sources/facebook_ads). Its Google Ads source loads four resources and its maintainers say they cannot test it regularly [P](https://dlthub.com/docs/dlt-ecosystem/verified-sources/google_ads), so write your own report queries. There is no TikTok source [P](https://github.com/dlt-hub/verified-sources/tree/master/sources); build one on dlt's REST source. Airbyte covers all three, including about 50 TikTok streams [P](https://docs.airbyte.com/integrations/sources/tiktok-marketing), but wants 4 CPUs, 8 GB and a local Kubernetes cluster [P](https://docs.airbyte.com/platform/using-airbyte/getting-started/oss-quickstart). Its Meta and Google connectors use ELv2, which mainly restricts reselling hosted integration [P](https://airbyte.com/blog/update-on-airbytes-license).

**Better Auth hardening.** CVE-2026-53514 let attackers accept organisation invitations with an unverified email; fixed in 1.6.11 [S](https://advisories.gitlab.com/npm/better-auth/CVE-2026-53514/). Require email verification, disable unused plugins, and limit provider registration, which by default is open to any signed-in user [P](https://www.better-auth.com/docs/plugins/sso).

**Token vault.** One KMS key wraps a data key per tenant. Bind ciphertext to tenant and connection through authenticated data, and let only the connector worker decrypt [U]. Infisical restricts external KMS to its Enterprise plan [P](https://infisical.com/pricing). Vault remains under BUSL [S](https://www.hashicorp.com/blog/hashicorp-updates-licensing-faq-based-on-community-questions).

**Contracts.** HTTP: each service publishes OpenAPI and clients are generated. Events and job payloads: define them in Zod 4, export JSON Schema (`z.toJSONSchema()`, Draft 2020-12 [P](https://zod.dev/json-schema)), and generate Pydantic v2 models with datamodel-code-generator (MIT [P](https://github.com/koxudaxi/datamodel-code-generator)). CI fails if generated files differ. Git is the schema registry. Consider TypeSpec, whose OpenAPI and JSON Schema emitters are stable [S](https://typespec.io/blog/typespec-1-0-GA-release/), once outsiders consume your API, and Protobuf with Buf once NATS streams carry many event types.

**Monorepo.** pnpm + Turborepo for TypeScript; a `uv` workspace (one shared lockfile [P](https://docs.astral.sh/uv/concepts/projects/workspaces/)) for Python. Turborepo's Python support is still off by default [P](https://github.com/vercel/turborepo/releases). Keep heavy ML workers outside the workspace, since it cannot hold conflicting requirements. OpenAI announced it would buy uv's maker in March 2026 [S](https://openai.com/index/openai-to-acquire-astral).

**Lineage in Postgres.** Immutable version tables for prompt, model, dataset, asset and workflow; one `run` table holding code commit, parameters, seed, provider and cost; and `run_input` / `run_output` link tables. That answers "what produced this creative?" without another service. DVC now belongs to lakeFS [S](https://lakefs.io/blog/lakefs-acquires-dvc/). Hugging Face gives 100 GB of private storage free; PRO includes 1 TB, then $18/TB [P](https://huggingface.co/docs/hub/storage-limits), which suits model weights.

**Cost ledger.** Append-only usage rows with a provider price version. Reserve budget before a call and settle after it. OpenMeter needs Kafka, ClickHouse and Postgres [P](https://github.com/openmeterio/openmeter); Lago is AGPL-3.0 [P](https://github.com/getlago/lago). Neither is needed before automated usage invoicing.

**Payments.** Paddle accepts software businesses worldwide except listed countries, and lists only Ukraine's occupied regions [P](https://www.paddle.com/help/legal/sanctions/which-countries-are-supported-by-paddle). Creem lists Ukraine with possible payout restrictions [P](https://docs.creem.io/merchant-of-record/supported-countries). Polar does not pay out there [P](https://polar.sh/docs/merchant-of-record/supported-countries). For local customers, plata by mono [P](https://www.monobank.ua/acquiring) and LiqPay [P](https://www.liqpay.ua/en/tariffs) both charge 1.3% on Ukrainian and 2% on foreign cards; WayForPay charges 2% with recurring billing [S](https://wayforpay.com/en/subscribes). Invoice pilots by bank transfer. Ask Paddle early whether defence-adjacent customers affect approval [U].

**CI/CD hygiene.** Set a 7-day cooldown: pnpm `minimumReleaseAge: 10080` (minutes; the default is one day [P](https://pnpm.io/supply-chain-security)) and uv `exclude-newer = "7 days"` [P](https://docs.astral.sh/uv/concepts/resolution/). Snyk says seven days would have blocked the May 2026 TanStack worm [S](https://snyk.io/blog/tanstack-npm-packages-compromised/). Pin actions to commit SHAs, avoid `pull_request_target`, and grant `id-token: write` only to the publishing job. npm 12 blocks install scripts by default [P](https://blog.github.com/changelog/2026-06-09-upcoming-breaking-changes-for-npm-v12/).

## 3. Monthly cost at three stages

**Assumptions [U].** Average file 30 MB, plus 50% for renditions. PoC 50 GB. MVP: 5 tenants × 2,000 files = 300 GB, 450 GB with renditions. Growth: 50 × 3,000 files = 4.5 TB, 6.75 TB with renditions. **Excluded:** LLM, image and video generation, GPUs, tax, payment fees and labour. Generation will probably exceed everything below.

| Item | Dev / PoC | MVP, 3–5 pilots | 50 tenants |
|---|---|---|---|
| App and workers | CX33 €8.99, else CPX32 €30.49 | AX42 €99.00 | 2 × CCX23 €73.49 = €146.98 |
| Postgres | Same VM | Same server | 2 × CCX33 €117.99 = €235.98 |
| Other servers | — | CPX22 €16.99 (staging, monitoring) | LB11 €7.49 + CPX22 €16.99 + 2 × CPX32 €30.49 = €85.46 |
| Server backups (20%) | €1.80 or €6.10 | — | — |
| *Servers in USD* | *$11.54 or $39.13* | *€115.99 = $124.05* | *€468.42 = $500.98* |
| R2 storage | 40 GB × $0.0185 = $0.74 | 440 GB × $0.0185 = $8.14 | 6,740 GB × $0.0185 = $124.69 |
| R2 reads | Free tier | Free tier | 10M × $0.36/M = $3.60 |
| Database backups on B2 | — | 0.2 TB × $6.95 = $1.39 | 1 TB = $6.95 |
| KMS | $1.00 | $1.00 | $3.00 + 98 × $0.03 = $5.94 |
| Domain, email, errors, CI [U] | $1.00 | $60.00 | $105.00 |
| **Total** | **$14–42** | **about $195** (plus €49 setup once) | **about $747, or $15 per tenant** |
| Options | — | Managed version: about $284 | ClickHouse +$162, two SSO connections +$250: about $1,159 |

R2 figures already subtract the free 10 GB and 10M reads. The managed MVP is Neon 1 CU × 730 h × $0.106 = $77.38, 50 GB × $0.35 = $17.50, Render Pro $25, three 2 GB services at $25, key-value store $20, plus the same $69.14 of R2, KMS and extras.

At $99 per tenant, Paddle would take 50 × ($4.95 + $0.50) = $272.50 a month, over a third of the infrastructure bill.

**Hosting price list**

| Option | Price per month |
|---|---|
| Hetzner Cloud, Helsinki [P](https://www.hetzner.com/cloud/regular-performance/) | 2 vCPU/4 GB €16.99; 4/8 €30.49; 8/16 €59.49 |
| Hetzner AX42 [P](https://www.hetzner.com/_resources/app/data/app/live_data_finder.md) | 8 cores, 64 GB, 2 × 512 GB NVMe: €99 + €49 setup |
| OVHcloud VPS [P](https://www.ovhcloud.com/en-ie/vps/) | 4/8 from €7.21; 8/24 from €19.96 (commitment terms unclear) |
| DigitalOcean [P](https://www.digitalocean.com/pricing/droplets) | 4/8 $48; 8/16 $96 |
| Render [P](https://render.com/pricing) | 2 GB service $25; 8 GB Postgres $100 |
| Railway [P](https://railway.com/pricing) | $20 per vCPU, $10 per GB RAM, $0.05/GB egress |
| Fly.io [P](https://docs.fly.io/about/pricing) | 2 vCPU/4 GB dedicated $66; managed Postgres from $38 |
| Vercel Pro [P](https://vercel.com/pricing) | $20 per developer, including $20 credit |
| Neon Launch [P](https://neon.com/pricing) | $0.106 per CU-hour, $0.35/GB |
| Supabase Pro [P](https://supabase.com/pricing) | $25; 8 GB compute $110; point-in-time recovery $100 per 7 days |
| Ubicloud Postgres, Germany [P](https://www.ubicloud.com/docs/about/pricing) | 2/8 $78; 4/16 $156 |
| RDS db.t4g.medium Multi-AZ, Frankfurt [S](https://sparecores.com/database/aws/db.t4g.medium) | $0.149 × 730 = $108.77 plus storage |

## 4. Recommendations per tier

**MVP (laptop, then one server)**
- Three deployables: NestJS modular monolith, Next.js, Python worker. Docker Compose locally with Postgres 18, Valkey and SeaweedFS.
- One AX42 plus one small VM, deployed with Kamal, with buckets, DNS and servers in OpenTofu. Before committing, place a test order: Hetzner reports delayed provisioning of some dedicated models since 21 December [P](https://status.hetzner.com/). OVHcloud or DigitalOcean is the fallback.
- Continuous WAL archiving to a second provider and a monthly restore drill. A single server is a single point of failure; tell pilots to expect hours, not minutes, to recover.
- Outbox, workflow engine, dlt connectors, Better Auth, RLS, KMS envelope encryption, cost ledger and lineage tables from day one. All are cheap now and painful to retrofit.
- Audit log as an insert-only table, exported monthly to a locked bucket prefix.

**Advanced (paying customers)**
- Move Postgres to a primary and standby, or to a managed service; add PgBouncer; plan PostgreSQL 19 for `REPACK (CONCURRENTLY)` and faster foreign-key checks [P](https://www.postgresql.org/about/news/postgresql-19-released-3449/).
- ClickHouse, NATS JetStream, OpenFGA, WorkOS and Paddle, each only when its trigger fires.
- k3s before managed Kubernetes. A server node needs 2 cores and 2 GB [P](https://docs.k3s.io/installation/requirements).

**Research Lab**
- DuckLake for versioned training and evaluation sets; MLflow for runs; Hugging Face for weights.
- Prisma 8, PostgreSQL 19 and pg_duckdb trials on a copy of the data.
- OpenBao and Keycloak as an on-premises profile for security-sensitive customers.

## 5. Traps and myths

- **"R2 is the cheapest."** From January it costs 2.7 times B2 per stored TB. It wins on egress and simplicity.
- **"AWS egress always kills you."** Direct S3 egress does, but CloudFront's $15 flat plan includes 50 TB and 10M requests with no overage charges [P](https://aws.amazon.com/cloudfront/pricing/).
- **"Signed provenance means safe."** The malicious TanStack packages carried genuine attestations [S](https://snyk.io/blog/tanstack-npm-packages-compromised/).
- **"`minimumReleaseAge: 7` means a week."** It means seven minutes.
- **"dlt verified means tested."** Not for Google Ads.
- **"Postgres 19 has graph queries and `FOR PORTION OF`."** Both were reverted [S](https://neon.com/postgresql/postgresql-19-new-features). Early 2026 articles still list them.
- **"dbt v2 is all open source."** `dbt OSS` is Apache-2.0; the default `dbt` distribution is not fully open [P](https://docs.getdbt.com/blog/comparing-dbt-and-dbt-oss).
- **Mixing Hetzner dedicated and cloud servers over vSwitch.** A vSwitch coupling fault has been open since 25 November [P](https://status.hetzner.com/). Use one private cloud network, or your own VPN.
- **Copying a Lemon Squeezy billing tutorial.** The service closes on 31 March 2027.

## 6. Could not verify

- Whether a **new** Hetzner account can order now. One review reports restrictions on new customers since 26 June [S](https://betterstack.com/community/guides/web-servers/hetzner-cloud-review/); the status page showed no such notice on 28 December; order-button text on plan pages was inconclusive.
- Hetzner's official price-adjustment document returned 404, so the April and June percentages are secondary. Current prices come from its product pages.
- S3 Frankfurt storage and RDS prices from AWS itself.
- Whether RDS or Supabase offers PostgreSQL 19 in general availability, and whether pgBackRest and PgBouncer support it.
- Whether the Prefect–Dagster and OpenAI–Astral deals have closed.
- Postgres and DuckDB adapter maturity in dbt v2.
- Whether OVHcloud's "from" prices need a commitment.
- When RustFS 1.0 became generally available; Garage's licence and version.
- Paddle payouts to a Ukrainian sole proprietor in practice. The policy page allows it; confirm in writing.
- Not evaluated in depth: Auth0, Ceph, Nx, Pulumi, Barman, WAL-G and standalone schema registries.
- Real rows per ad, file sizes and tenant counts. Replace section 3's assumptions with measured data in the first month.

## 7. Sources

Every claim links to its source inline. The ones carrying the biggest decisions:

- PostgreSQL: [versions](https://www.postgresql.org/support/versioning/), [19 notes](https://www.postgresql.org/docs/current/release-19.html), [18 notes](https://www.postgresql.org/docs/18/release-18.html), [RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html), [PgBouncer](https://www.pgbouncer.org/features.html)
- ORMs: [Prisma releases](https://github.com/prisma/prisma/releases), [Drizzle releases](https://github.com/drizzle-team/drizzle-orm/releases), [Kysely](https://github.com/kysely-org/kysely/releases), [MikroORM](https://github.com/mikro-orm/mikro-orm/releases)
- Storage: [MinIO](https://github.com/minio/minio), [SeaweedFS](https://github.com/seaweedfs/seaweedfs), [RustFS](https://github.com/rustfs/rustfs/releases), [R2](https://developers.cloudflare.com/r2/pricing/), [B2](https://www.backblaze.com/cloud-storage/pricing), [Hetzner](https://www.hetzner.com/storage/object-storage/)
- Hosting: [CPX](https://www.hetzner.com/cloud/regular-performance/), [CX/CAX](https://www.hetzner.com/cloud/cost-optimized/), [CCX](https://www.hetzner.com/cloud/general-purpose/), [load balancer](https://www.hetzner.com/cloud/load-balancer/), [backups](https://docs.hetzner.com/cloud/billing/faq/)
- Data tools: [dlt](https://github.com/dlt-hub/verified-sources), [Airbyte licence](https://docs.airbyte.com/community/licenses/), [dbt v2 GA](https://docs.getdbt.com/blog/dbt-v2-is-ga), [Dagster FAQ](https://dagster.io/dagster-customer-faq)
- Billing: [Stripe countries](https://stripe.com/global), [Paddle countries](https://www.paddle.com/help/legal/sanctions/which-countries-are-supported-by-paddle), [Lemon Squeezy](https://www.lemonsqueezy.com/blog/2026-update)
- Security: [LiteLLM advisory](https://osv.dev/vulnerability/PYSEC-2026-2), [TanStack analysis](https://snyk.io/blog/tanstack-npm-packages-compromised/), [Better Auth advisories](https://advisories.gitlab.com/pkg/npm/better-auth/)
