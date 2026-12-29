# 08 · Orchestration, agents, gateways, evals, observability

As of 2026-12-28. Every tag links to its source:
**P** = primary page opened in this session · **S** = secondary page, or search-result text only · **U** = my inference, estimate or arithmetic.

## 1. Key findings that change architecture decisions

1. **Use Temporal, hosted, from day one.** Since 2026-09-15 Temporal Cloud has a pay-as-you-go plan with a $0 minimum ([P](https://temporal.io/change-log)): $50 per million Actions, 10% of usage for support, $5 + $5 monthly credits ([P](https://docs.temporal.io/cloud/pricing.md)). I estimate ≈$9/month at 1k pipelines and ≈$760 at 50k (U, arithmetic in 2A). Workers, provider keys and media stay on your side, as long as payloads carry only IDs and URIs (U).
2. **The same engine can be the job queue.** Standalone Activities went GA on 2026-09-15, including TypeScript and Python ([P](https://temporal.io/changelog/standalone-activities-durable-job-processing-ga)). Priority and Fairness went GA in May ([P](https://temporal.io/changelog/priority-fairness-generally-available)), with one fairness key per tenant ([P](https://docs.temporal.io/develop/task-queue-priority-fairness.md)). Do not run BullMQ or RabbitMQ beside it in the MVP (U).
3. **Engine price should not decide.** Even $10 of media per pipeline is $10,000/month at 1k pipelines, against under $100 for any engine priced below (U). Decide on TypeScript + Python, multi-day waits and re-run semantics.
4. **Paid generation calls are not idempotent, and Temporal retries them.** Temporal only recommends idempotent Activities ([P](https://docs.temporal.io/activities.md)). OpenRouter documents an idempotency header for webhook deliveries but none for submitting a video job ([P](https://openrouter.ai/docs/guides/overview/multimodal/video-generation.md)). Write an intent row, submit, store the provider job ID, then wait for webhook or poll. After an ambiguous timeout, reconcile instead of resubmitting (U).
5. **No gateway checked offers a hard budget cap.** LiteLLM says its holds do not make a budget a hard ceiling ([P](https://docs.litellm.ai/docs/proxy/budget_reservation.md)). On Vercel the request that crosses the limit can still finish ([P](https://vercel.com/docs/ai-gateway/observability-and-spend/budgets)). Cloudflare's spend limits are eventually consistent ([P](https://developers.cloudflare.com/ai-gateway/features/spend-limits/)). Keep a reserve→settle ledger in Postgres and check it before every paid Activity.
6. **Keep LiteLLM out of the critical path.** It had backdoored PyPI releases in March ([P](https://docs.litellm.ai/blog/security-update-march-2026)) and, in April, a pre-auth SQL injection attacked about 36 hours after the advisory was indexed ([S](https://www.securityweek.com/fresh-litellm-vulnerability-exploited-shortly-after-disclosure/)). Two more Criticals were published on 2026-12-18: unauthenticated admin takeover ([P](https://github.com/BerriAI/litellm/security/advisories/GHSA-pr9m-xfj5-j534)) and any virtual key reading the master key ([P](https://github.com/BerriAI/litellm/security/advisories/GHSA-6g5v-v6mm-qqfv)).
7. **Human waits plus deployments are Temporal's real cost.** A Pinned workflow keeps its old workers until it drains; long-lived ones need Continue-as-New or Auto-Upgrade with patching ([P](https://docs.temporal.io/production-deployment/worker-deployments/worker-versioning.md)). Closed histories last at most 90 days ([P](https://docs.temporal.io/cloud/limits.md)). So: a thin parent workflow holds the approval, each stage is a child workflow, and Postgres + object storage are the record (U).
8. **"Re-run one step" belongs in your data model.** Temporal's Reset restarts a run from a Workflow Task boundary ([P](https://docs.temporal.io/workflow-execution/event)). Address each stage by a hash of its inputs and re-run it as a new stage workflow (U). DBOS does offer fork and rewind from a chosen step ([P](https://docs.dbos.dev/typescript/tutorials/workflow-management)).
9. **LangGraph belongs inside an Activity.** Resuming means calling `invoke(None, config)` again, and a crash before the first durable checkpoint looks like a run that never started ([P](https://docs.langchain.com/oss/python/langgraph/checkpointers)). Self-hosting its Agent Server is Enterprise-only ([P](https://www.langchain.com/pricing)).
10. **MCP became stateless** in the 2026-07-28 revision. The handshake and sessions are gone. HTTP+SSE is deprecated, and Client ID Metadata Documents replace Dynamic Client Registration ([P](https://modelcontextprotocol.io/specification/2026-07-28/changelog.md)). Plan to migrate any existing custom MCP server. A2A has no role here.
11. **Langfuse v3 now gets security patches only, and those stop at the end of January 2027** ([P](https://langfuse.com/self-hosting/upgrade/upgrade-guides/upgrade-v3-to-v4)). v4 on Docker Compose wants 4 cores, 16 GiB RAM and 100 GiB disk ([P](https://langfuse.com/self-hosting/deployment/docker-compose)). Use Langfuse Cloud for the MVP; check the version of any instance you already run.
12. **Ads are a demonstrated injection channel.** Unit 42 found a page with 24 injection attempts meant to get a scam ad past an AI ad reviewer; it knows of no confirmed success ([P](https://unit42.paloaltonetworks.com/ai-agent-prompt-injection/)). OCR text, transcripts and reviews must only reach a model that has no tools or secrets.

## 2. Comparison tables

### 2A. Durable execution

| Option | Licence | TypeScript + Python | Waiting days for a human | Limits, replay, tenancy | Self-hosting | ≈$/month, 1k → 50k (U) |
|---|---|---|---|---|---|---|
| **Temporal** | MIT ([P](https://temporal.io/llm-info)) | Native SDKs for both ([P](https://temporal.io/llm-info)) | Signals and timers ([P](https://docs.temporal.io/cloud/actions.md)) | Deterministic code; versioning GA ([P](https://temporal.io/llm-info)); 2 MB payload, 51,200 events, 2,000 pending per workflow (≤500 advised) ([P](https://docs.temporal.io/cloud/limits.md)) | One server + Postgres + UI; no HA; minor versions one by one, short outage each ([P](https://docs.temporal.io/self-hosted-guide/small-deployment.md)) | 9 → 760 |
| **DBOS** | MIT library ([P](https://github.com/dbos-inc/dbos-transact-ts)) | Both, but cross-language calls need "portable" JSON ([P](https://docs.dbos.dev/explanations/portable-workflows)) | Durable sleep for days or weeks, `recv` ([P](https://github.com/dbos-inc/dbos-transact-ts)) | Queues with concurrency, rate limits, priority ([P](https://github.com/dbos-inc/dbos-transact-ts)); fork/rewind by step | Your Postgres only; self-hosted Conductor is Enterprise ([P](https://dbos.dev/dbos-pricing)) | 0 → 0, or 99 → 220 with Conductor |
| **Hatchet** | MIT ([P](https://hatchet.run/blog/two-years-open-source)) | Both ([P](https://hatchet.run/versus/hatchet-vs-temporal)) | Durable tasks, event triggers ([P](https://hatchet.run/versus/hatchet-vs-temporal)); cloud retention 7 days ([P](https://hatchet.run/pricing)) | Fairness, global rate limits, worker slots ([P](https://hatchet.run/versus/hatchet-vs-temporal)); Python SDK v2 with many breaking changes on 2026-11-30 ([P](https://docs.hatchet.run/reference/changelog/python)) | Engine + Postgres ([S](https://github.com/hatchet-dev/hatchet)) | 0 → 40 |
| **Restate** | BSL 1.1, Apache-2.0 after 4 years; own production use allowed ([P](https://raw.githubusercontent.com/restatedev/restate/main/LICENSE)) | Both ([P](https://github.com/restatedev/restate)) | Awakeables, durable sleep ([P](https://www.restate.dev/pricing)) | Each action billed per started 64 KiB ([P](https://www.restate.dev/pricing)) | Binary, Docker or Helm ([P](https://github.com/restatedev/restate)) | 0–75 → rate not published |
| **Inngest** | SSPL, Apache-2.0 after 3 years ([P](https://raw.githubusercontent.com/inngest/inngest/main/LICENSE.md)) | Both; some features TypeScript-only ([S](https://inngest.com/docs/reference/python)) | Runs up to 30/90/366 days by plan ([P](https://www.inngest.com/pricing)) | 100 concurrent steps on Pro ([P](https://www.inngest.com/pricing)) | Possible ([P](https://www.inngest.com/pricing)) | 99 → 225 |
| **Trigger.dev** | Apache-2.0 ([P](https://trigger.dev/pricing)) | TypeScript tasks; Python only as scripts they call ([P](https://trigger.dev/pricing)) | Waits over 5 s are free of compute ([P](https://trigger.dev/pricing)) | 200+ concurrent runs on Pro; customer env vars exposed in November 2026 ([S](https://startwithidentity.com/blog/2026-11-05-trigger-dev-says-attacker-read-environment-variables-for-a-subset-of-organizations/)) | Possible ([P](https://trigger.dev/pricing)) | 50 → 2,400, compute included |
| **Cloudflare Workflows** | Proprietary | TypeScript; Python ([S](https://blog.cloudflare.com/python-workflows/)) | Up to 5 years ([P](https://developers.cloudflare.com/workflows/reference/limits/)) | 1 MiB step result, 10k–25k steps ([P](https://developers.cloudflare.com/workflows/reference/limits/)) | No | ~0 → 18 + plan fee |
| **AWS Lambda durable functions** | Proprietary | Both ([P](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html)) | Up to 1 year ([P](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html)) | Checkpoint/replay | No | 1 → 45 + compute |
| **AWS Step Functions** | Proprietary | Graph DSL ([P](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html)) | Callback tasks (U) | Every retry is a billed transition ([P](https://aws.amazon.com/step-functions/pricing/)) | No | 2 → 125 |
| **Prefect / Dagster** | Not checked | Python only (U) | — | Prefect agreed to buy Dagster on 2026-07-13 ([P](https://dagster.io/blog/prefect-is-acquiring-dagster)) | Yes (U) | Not priced |
| **BullMQ flows** | MIT (U) | Both can add and consume ([P](https://docs.bullmq.io/guide/flows)) | None documented ([P](https://docs.bullmq.io/guide/flows)) | Parent/child trees, no workflow replay | Redis | 0 + Redis |

**Assumptions per pipeline (U).** One parent and five child workflows; 40 steps, 20 of them five-minute generation jobs; 30% retries; one heartbeat a minute; 1 MB history open 48 hours, kept 30 days. That gives 225 Temporal Actions, 68 DBOS checkpoints, 46 Hatchet or Trigger.dev runs, 70 Inngest executions, 94 Restate actions, 56 Cloudflare steps, 74 Lambda operations or 100 Step Functions transitions.

**Temporal at 50k:** 11.25M Actions × $50/M = $562; storage $139; support $70; credits −$10; total ≈$761. Heartbeats are 130 of the 225 Actions; completing jobs by webhook → Signal instead brings the total to ≈$475.

**Temporal, other points:** server 1.33.0 (17 December) needs a visibility-schema update first, and security fixes for 1.31 and 1.32 came a day later ([P](https://github.com/temporalio/temporal/releases)). Self-hosting means keeping up with that. Nexus is GA ([P](https://temporal.io/llm-info)) but links namespaces and teams; one developer does not need it (U).

**Unit prices:**
- DBOS: $99 with 1M checkpoints, then $50/M ([P](https://dbos.dev/dbos-pricing)).
- Hatchet: $30/M runs after 1M free ([P](https://hatchet.run/pricing)).
- Inngest: $99 with 1M executions, then $50/M ([P](https://www.inngest.com/pricing)).
- Trigger.dev: $0.0000338/s plus $0.25 per 10k runs ([P](https://trigger.dev/pricing)); I assumed 30 s active per run.
- Cloudflare: $0.80 per 100k steps after 500k ([P](https://developers.cloudflare.com/workflows/reference/pricing/)).
- Lambda: $8/M operations, $0.25/GB written ([P](https://aws.amazon.com/lambda/pricing/)).
- Step Functions: $25/M transitions ([P](https://aws.amazon.com/step-functions/pricing/)).

**When another engine wins (U):**
- **DBOS:** the pipeline is mostly one language, or operations must be "just Postgres", or step-level fork matters more than polyglot workers.
- **Hatchet:** the main problem is queueing tens of millions of GPU tasks with per-tenant limits.
- **Restate:** you want a push model over serverless handlers and accept BSL.
- **Cloudflare or Lambda:** everything else already runs there.
- **Inngest or Trigger.dev:** the product stays TypeScript-only.
- **BullMQ:** short fan-out inside an app that already uses it.

### 2B. Agent frameworks

| Framework | Language | Typed output and durability | Verdict |
|---|---|---|---|
| **Pydantic AI** 2.84.0, MIT ([P](https://pypi.org/project/pydantic-ai/)) | Python | Typed output (U); Temporal, DBOS, Prefect, Restate, Lambda, Hatchet and more ([P](https://pydantic.dev/docs/ai/capabilities/durable_execution/overview/)) | Python default |
| **Vercel AI SDK 7** ([S](https://vercel.com/blog/ai-sdk-7)) | TypeScript | `Output.object` with a schema; Temporal plugin runs model calls as Activities ([P](https://docs.temporal.io/develop/typescript/integrations/ai-sdk)) | TypeScript default |
| **LangGraph** 1.3.6, MIT ([P](https://pypi.org/project/langgraph/)) | Python, TypeScript | Temporal integration listed for Python only ([P](https://docs.temporal.io/integrations.md)), marked experimental ([S](https://python.temporal.io/temporalio.contrib.langgraph.LangGraphPlugin.html)) | Bounded loops only |
| **OpenAI Agents SDK** 0.30.0, MIT ([P](https://pypi.org/project/openai-agents/)) | Both | Temporal in both languages ([P](https://docs.temporal.io/integrations.md)) | Pre-1.0; OpenAI-centred (U) |
| **Claude Agent SDK** 0.2.205, MIT plus Commercial Terms, alpha ([P](https://pypi.org/project/claude-agent-sdk/)) | Python shown | Temporal for Python ([P](https://docs.temporal.io/integrations.md)) | File and coding agents (U) |
| **Google ADK** 2.17.1, Apache-2.0 ([P](https://pypi.org/project/google-adk/)) | Python, Go, TypeScript | Graph runtime with human-in-the-loop ([P](https://pypi.org/project/google-adk/)); Temporal ([P](https://docs.temporal.io/integrations.md)) | If committed to Gemini |
| **Mastra**, Apache-2.0 plus paid `ee/` ([P](https://mastra.ai/docs/community/licensing.md)) | TypeScript | Temporal listed ([P](https://docs.temporal.io/integrations.md)), experimental ([S](https://socket.dev/npm/package/@mastra/temporal/overview/0.2.6)) | Skip: overlaps Temporal; npm scope hijacked 2026-06-17 ([S](https://snyk.io/blog/a-forgotten-contributor-account-compromised-the-entire-mastra-npm-package-scope/)) |
| **DSPy** 3.5.1, MIT ([P](https://pypi.org/project/dspy/)) | Python | Not an orchestrator | Offline prompt optimiser |

**Do workflows beat agents here?** The evidence is indirect but consistent:
- Across 260 configurations, multi-agent setups ranged from +80.8% on decomposable financial reasoning to −70.0% on sequential planning, against a single agent ([P](https://arxiv.org/abs/2512.08296)).
- Code-defined control flow scored 35.56% against 18.00% on TravelPlanner, with 96% fewer constraint violations ([P](https://arxiv.org/abs/2508.02721)). This is a preprint and one benchmark.
- Anthropic recommends workflows for well-defined tasks and warns that agents add cost and compounding errors ([P](https://www.anthropic.com/engineering/building-effective-agents)).

This pipeline has known, sequential stages, so code should own control flow. I found no direct study of media pipelines.

### 2C. Model gateways

| Option | Fee / licence | Budgets | Video and files | Concern |
|---|---|---|---|---|
| **Own thin router + ledger** | Your time | Exact reserve→settle | Full provider features | You maintain adapters |
| **OpenRouter** | 5.5% on credits; own keys free up to $25k list price/month, then 5% ([P](https://openrouter.ai/pricing)) | Cap per API key ([P](https://openrouter.ai/pricing)); holds estimated cost of running video jobs ([P](https://openrouter.ai/docs/guides/overview/multimodal/video-generation.md)) | Async video API, signed webhooks, `usage.cost` ([P](https://openrouter.ai/docs/guides/overview/multimodal/video-generation.md)) | Video is not eligible for zero data retention ([P](https://openrouter.ai/docs/guides/overview/multimodal/video-generation.md)) |
| **Vercel AI Gateway** | 0% markup, own keys included ([P](https://vercel.com/docs/ai-gateway/pricing)) | Team, project, key, member ([P](https://vercel.com/docs/ai-gateway/observability-and-spend/budgets)) | Async video jobs mentioned ([P](https://vercel.com/docs/ai-gateway/pricing)) | Per-tag reporting costs extra ([P](https://vercel.com/docs/ai-gateway/pricing)) |
| **Cloudflare AI Gateway** | Core free; 5% on credits ([P](https://developers.cloudflare.com/ai-gateway/reference/pricing/)) | USD caps, 100 policies per gateway ([P](https://developers.cloudflare.com/ai-gateway/features/policies/)) | Not verified | Spend limits already deprecated in favour of Policies ([P](https://developers.cloudflare.com/ai-gateway/features/spend-limits/)) |
| **LiteLLM** 1.115.1 | MIT ([P](https://pypi.org/project/litellm/)) plus Enterprise | Basic budgets free; tag and per-model budgets paid ([P](https://docs.litellm.ai/docs/enterprise)) | Video endpoints with cost tracking, 10 providers ([P](https://docs.litellm.ai/docs/videos)) | Security record: six pages of advisories ([P](https://github.com/BerriAI/litellm/security/advisories)) |
| **Bifrost** | Apache-2.0 ([P](https://github.com/maximhq/bifrost)) | Keys, teams, customers ([P](https://github.com/maximhq/bifrost)) | Video not mentioned ([P](https://github.com/maximhq/bifrost)) | Benchmarks are the vendor's own |
| **Portkey** | MIT; 2.0 in pre-release ([P](https://github.com/Portkey-AI/gateway)) | Not verified | Not verified | Bought by Palo Alto Networks, 2026-05-29 ([P](https://www.paloaltonetworks.com/company/press/2026/palo-alto-networks-completes-acquisition-of-portkey-to-secure-ai-agents)) |
| **Langfuse AI Gateway** | MIT ([P](https://langfuse.com/blog/introducing-gateway.md)) | Limits and fallback on the roadmap ([P](https://langfuse.com/blog/introducing-gateway.md)) | Not stated | Public beta since November ([S](https://langfuse.com/changelog/2026-11-04-ai-gateway-public-beta)) |

**If you must run LiteLLM:** private network only; ≥1.114.1, or a patched 1.108.33, 1.112.9 or 1.113.7 ([P](https://github.com/BerriAI/litellm/security/advisories/GHSA-6g5v-v6mm-qqfv)); pinned image digest with the cosign signature verified. Releases now use PyPI Trusted Publishing with attestations ([P](https://pypi.org/project/litellm/)).

### 2D. Observability and evals

| Tool | Licence / owner | Price or footprint | Role |
|---|---|---|---|
| **Langfuse** 4.106 | Core MIT ([S](https://clickhouse.com/blog/clickhouse-acquires-langfuse-open-source-llm-observability)); ClickHouse since 2026-01-16, no licence change planned ([P](https://langfuse.com/blog/announcing-acquisition)) | Free 50k units; Core $29 with 100k, then $8→$6 per 100k ([P](https://langfuse.com/pricing)) | **Default** for traces, datasets, prompts, scores |
| Phoenix | Elastic License 2.0 ([P](https://arize.com/docs/phoenix/self-hosting/license)) | Self-host free | Local debugging |
| Opik | Apache-2.0 ([P](https://raw.githubusercontent.com/comet-ml/opik/main/LICENSE)) | Runs on ClickHouse ([S](https://www.agenticwire.news/article/arize-phoenix-vs-opik)) | Fallback if Langfuse's terms change |
| Braintrust | Proprietary | $0 / $249 ([P](https://www.braintrust.dev/pricing)) | Only if evals become a team's daily work |
| Logfire | SaaS | 10M records free, Team $49; self-host only in Enterprise ([P](https://pydantic.dev/pricing.md)) | Alternative for Python-heavy stacks |
| **Grafana Cloud** | SaaS | Free: 10k series, 50 GB logs, 50 GB traces, 14 days ([P](https://grafana.com/pricing/)) | **Default** for infrastructure |
| SigNoz | MIT core, separate `ee/` ([P](https://raw.githubusercontent.com/SigNoz/signoz/main/LICENSE)) | App + ClickHouse ([S](https://betterstack.com/community/comparisons/grafana-cloud-vs-signoz/)) | Simpler than self-hosting the Grafana stack |
| **Promptfoo** 0.128.0 ([P](https://github.com/promptfoo/promptfoo/releases)) | MIT, now part of OpenAI ([P](https://github.com/promptfoo/promptfoo)) | CLI | **Default** CI gate |
| DeepEval 4.3.7 | Apache-2.0 ([P](https://pypi.org/project/deepeval/)) | pytest-style | CI gate for Python workers |
| Inspect 0.3.298 | MIT ([P](https://pypi.org/project/inspect-ai/)) | 200+ ready evals | Research Lab |
| Ragas 0.4.4 | Apache-2.0 ([P](https://pypi.org/project/ragas/)) | Library | Only if you build RAG |
| MLflow 3.19.0 | Apache-2.0 ([P](https://pypi.org/project/mlflow/)) | Self-host | When classical ML needs a registry |
| W&B Weave 0.54.1 | Apache-2.0 SDK ([P](https://pypi.org/project/weave/)) | — | No unique need |

**Langfuse arithmetic (U):** about 61 units per pipeline. 1k pipelines fit in Core at $29. 50k is 3.05M units: $29 + $72 + $144 ≈ $245.

**OpenTelemetry GenAI conventions** moved to their own repository, whose schema path still reads `semconv-genai-dev` ([P](https://github.com/open-telemetry/semantic-conventions-genai)). Articles through September 2026 report "Development" status ([S](https://dev.to/azena-ai/opentelemetrys-genai-semantic-conventions-are-not-stable-yet-heres-what-actually-shipped-in-2026-3mke)). Emit OTel spans, but keep attribute names in one module.

### 2E. Protocols and n8n

| Item | State | Use here |
|---|---|---|
| **MCP** | 2026-07-28 is current; Tasks and MCP Apps are extensions; TypeScript, Python, Go and C# SDKs support it ([P](https://blog.modelcontextprotocol.io/posts/2026-07-28/)). Next revisions targeted for 2027-03-30 and 2027-09-28 ([S](https://microsoft.github.io/mcp-azure-security-guide/whats-new/)). The official registry announces no GA ([P](https://github.com/modelcontextprotocol/registry)) | External façade after MVP: read-only insights, and "start pipeline" returning a handle. Never internal RPC |
| **A2A** | 1.0 in March 2026; 150+ organisations; joined AAIF 2026-08-17 ([P](https://aaif.io/blog/a2a-joins-aaif)) | None. It connects agents of different owners; you own both ends |
| **Agent Skills** | Donated to AAIF 2026-10-22; 70+ platforms ([P](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation)) | Developer tooling, not runtime |
| **n8n** | Allowed: hidden backend use, including customers connecting their own accounts to workflows you built. Not allowed without an Enterprise licence: customers building or configuring workflows ([P](https://docs.n8n.io/n8n-community-license/community-license/license-faq.md)) | Internal glue: alerts, CRM sync, throwaway prototypes. Not the core |

**MCP security:** in April 2026 OX Security disclosed command injection through user-supplied STDIO server settings across a dozen-plus projects, LiteLLM included. Several vendors, Anthropic among them, declined to change the behaviour ([P](https://www.ox.security/mcp-supply-chain/)). Never accept a STDIO command from users or tenants.

## 3. Recommendations by tier

### MVP

| Layer | Choose | Why | Alternative | Switch when |
|---|---|---|---|---|
| Orchestration | Temporal Cloud, dev server locally. TypeScript workflows beside NestJS; Python Activities on their own task queues | Polyglot, multi-day waits, no cluster; new accounts get $150 credit for 90 days ([P](https://temporal.io/llm-info)) | DBOS | One language is enough, or Temporal's determinism rules slow you down after two weeks |
| Model access | Own `ModelGateway` contract and ledger; direct adapters for the top media providers; OpenRouter for the long tail | Exact costs, full media features, one video API to experiment with | Vercel AI Gateway | Fees pass ~$100/month → bring your own keys |
| LLM calls | AI SDK + Zod in TypeScript, Pydantic AI in Python, used for typed calls; no autonomous agents in the core | Typed output, small surface | Provider SDKs directly | — |
| Traces | Langfuse Cloud Core; OTel to Grafana Cloud Free | ≈$29/month, nothing to operate | Logfire | Cloud bill exceeds a 16 GiB server, or data must stay in-house → Langfuse v4 self-hosted |
| Evals | Promptfoo in CI; Langfuse datasets; human labels from the approval screen | Approvals produce labels for free | DeepEval | Python-side evals dominate |
| Caching | Exact match: hash of tenant, model version, prompt version, inputs, parameters, seed | Doubles as the idempotency key | Provider prompt caching | — |

Workflow rules (U):
- Pass URIs, never media: the payload limit is 2 MB.
- Give each generation job its own Activity and its own ledger row.
- Set explicit attempt limits on paid calls.
- Escalate approvals with timers and expire them.

### Advanced

- **Own GPUs.** Run Python workers on a GPU task queue. Temporal can size Cloud Run worker pools down to zero, in Public Preview, but scale-in may stop an instance mid-Activity ([P](https://docs.temporal.io/serverless-workers/cloud-run.md)). Google says GPUs can be attached ([S](https://cloud.google.com/blog/products/serverless/temporal-serverless-workers-on-cloud-run-worker-pools)). *Switch from APIs when* one model's API bill exceeds an always-on GPU.
- **Tenant fairness.** Enable fairness keys once tenants compete for GPUs; Cloud adds 0.1 Action per Action ([P](https://docs.temporal.io/cloud/pricing.md)). Fairness is not a concurrency limit, so keep quotas in the ledger.
- **External Storage** for payloads: Public Preview in TypeScript, 256 KiB threshold ([P](https://docs.temporal.io/develop/typescript/best-practices/data-handling/external-storage.md)). Adopt at GA.
- **Bounded agent loops** for competitor research and hypothesis critique, inside one Activity, with step and cost limits.
- **Calibrated judges** (below), then offline **GEPA** on the two or three busiest prompts.
- **MCP façade** on the stateless revision.
- **Self-host Temporal** only for data residency or learning; `numHistoryShards` is fixed at first start, so set 512 ([P](https://docs.temporal.io/self-hosted-guide/small-deployment.md)).

### Research Lab

- GEPA vs MIPROv2 vs hand-tuning on one labelled set and one budget.
- An agentic "creative director" vs the fixed workflow, at equal spend, judged blind.
- A CaMeL-style capability layer for a tool-using agent. The original solved 77% of AgentDojo tasks with provable security, against 84% undefended ([P](https://arxiv.org/abs/2503.18813)).
- The same stage built on DBOS, comparing code size and recovery.
- An injection red-team set of ads, using Inspect or Promptfoo.

### Judge calibration and CI gating

1. Two people label 100–200 creatives per dimension. Compute human–human Krippendorff's α or Cohen's κ first; that is the judge's ceiling (U).
2. Use binary or three-point rubrics. Take the judge from a different model family than the generator. In pairwise mode, swap the order (U).
3. Report chance-corrected agreement plus sensitivity and specificity. Raw judge averages are biased; an ICML 2026 paper gives a correction with confidence intervals from a human-labelled set ([P](https://arxiv.org/abs/2511.21140)). Prediction-powered estimators can have lower variance under stated conditions ([P](https://arxiv.org/abs/2601.05420)).
4. Recalibrate whenever the judge model, its prompt or the creative mix changes (U).
5. In CI, run deterministic checks first (duration, safe zones, banned words, schema), then 30–50 golden cases per pull request and the full set nightly. Block on the confidence interval of the paired difference, not on an absolute score (U).
6. A judge measures craft and brand compliance. Do not treat it as a click-through predictor until real data supports that (U).

### Prompt optimisation, memory, caching

- **GEPA**, in a six-task study by its authors, beat MIPROv2 by over 10 points and used up to 35× fewer rollouts than GRPO ([P](https://proceedings.iclr.cc/paper_files/paper/2026/hash/0e9e708b6f48e14fd0ac29e167413f76-Abstract-Conference.html)). Its authors quote 100–500 evaluations and as few as 3 examples ([P](https://github.com/gepa-ai/gepa)). Without a calibrated metric it optimises judge bias (U).
- **Context engineering** here means giving each stage only the typed outputs it needs, not the whole pipeline history (U).
- **Memory products:** not needed. Brand rules, past hypotheses and results are structured rows in Postgres (U). In one study long context recalled facts better than a Mem0-based system on two benchmarks; memory became cheaper after about ten turns at 100k tokens ([P](https://arxiv.org/abs/2603.04814)). That is a chat workload, not yours.
- **Semantic caching:** avoid. An ICML 2026 attack reached an 86% hit rate in hijacking responses ([P](https://arxiv.org/abs/2601.23088)), a cross-tenant risk. Production hit rates are quoted at 20–45% ([S](https://dev.to/gauravdagde/llm-semantic-caching-the-95-hit-rate-myth-and-what-production-data-actually-shows-8ga)), and near-duplicate creatives are the wrong answer here anyway.

### Security blueprint for third-party ad content

1. **Quarantine.** One model reads raw OCR, transcripts and reviews. It has no tools, secrets or tenant data, and returns enums, numbers and short capped strings.
2. **Fix the plan first.** Control flow is chosen before untrusted data is read. Later prompts receive typed facts and IDs, never raw text. This follows published design patterns ([P](https://arxiv.org/abs/2506.08837)).
3. **Rule of Two.** One session may combine at most two of: untrusted input, sensitive access, state change or external communication ([P](https://ai.meta.com/blog/practical-ai-agent-security/)). Publishing runs separately, behind human approval, with its own credential.
4. **Filters are extra, not the boundary.** Adaptive attacks beat most of 12 published defences more than 90% of the time ([P](https://arxiv.org/abs/2510.09023)).
5. **Dependencies.** Commit lockfiles, delay new versions, block install scripts. pnpm's documentation gives defaults of a one-day minimum release age and blocked build scripts ([P](https://pnpm.io/supply-chain-security)); npm 12 stopped running install scripts by default ([S](https://socket.dev/blog/npm-12)). Set an equivalent `exclude-newer` delay in uv (U).
6. **CI.** No `pull_request_target` on fork code, actions pinned by SHA, publish tokens unavailable to test jobs.

## 4. Traps and myths

- **"Provenance means safe."** TanStack's 84 malicious versions went out through its legitimate trusted-publisher identity ([P](https://tanstack.com/blog/npm-supply-chain-compromise-postmortem)). A release delay would probably have helped more (U).
- **"Judges agree with humans 90% of the time."** Ask for chance-corrected figures. Do not cite "Reliability without Validity" (arXiv 2606.19544): arXiv administrators withdrew it for quality ([P](https://arxiv.org/abs/2606.19544)).
- **"More agents, better output."** See the −70% case above.
- **"n8n forbids using customers' credentials."** Older documentation text said so ([S](https://community.n8n.io/t/n8n-as-a-saas-backend-how-much-does-the-license-allow/238586)); the current FAQ asks who controls the workflow logic. Get written confirmation before relying on it.
- **Vendor comparison pages age badly.** Hatchet's still says simple Temporal jobs need a workflow ([P](https://hatchet.run/versus/hatchet-vs-temporal)); that ended in September.
- **"A managed platform is safer for secrets."** Trigger.dev and LiteLLM show that whatever stores provider keys is the target. Prefer engines that never see them.
- **"The gateway handles budgets."** See finding 5.

## 5. Could not verify

- Restate Cloud's per-million rate; its pages show only a free tier and "from $75".
- Whether Hatchet or Inngest bill retries; how Hatchet's 7-day retention affects longer waits.
- Trigger.dev's root cause and scope: no full report found.
- Whether the Prefect–Dagster deal has closed.
- Hardware needs of small self-hosted Temporal: the official guide gives none.
- Video support in Cloudflare, Bifrost and Portkey gateways; submission idempotency at individual video providers.
- Official stability label for the GenAI conventions; the pages opened show none.
- Licences of AI SDK 7, BullMQ, Prefect and Dagster.
- Independent (non-vendor) semantic-cache hit rates, or injection rates in ad libraries.
- Billing and availability of these services from Ukraine.
- My workload model: replace it with measured Actions after the first 100 pipelines.

## 6. Sources

Inline links are the full list. The ones that carry the decisions:

- **Temporal:** [pricing](https://docs.temporal.io/cloud/pricing.md), [Actions](https://docs.temporal.io/cloud/actions.md), [limits](https://docs.temporal.io/cloud/limits.md), [changelog](https://temporal.io/change-log), [worker versioning](https://docs.temporal.io/production-deployment/worker-deployments/worker-versioning.md), [small deployment](https://docs.temporal.io/self-hosted-guide/small-deployment.md), [integrations](https://docs.temporal.io/integrations.md)
- **Other engines:** [DBOS](https://dbos.dev/dbos-pricing), [Hatchet](https://hatchet.run/pricing), [Restate licence](https://raw.githubusercontent.com/restatedev/restate/main/LICENSE), [Inngest](https://www.inngest.com/pricing), [Trigger.dev](https://trigger.dev/pricing), [Cloudflare](https://developers.cloudflare.com/workflows/reference/limits/), [Lambda](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html)
- **Gateways:** [LiteLLM incident](https://docs.litellm.ai/blog/security-update-march-2026), [LiteLLM advisories](https://github.com/BerriAI/litellm/security/advisories), [OpenRouter video](https://openrouter.ai/docs/guides/overview/multimodal/video-generation.md), [Vercel budgets](https://vercel.com/docs/ai-gateway/observability-and-spend/budgets)
- **Protocols and licences:** [MCP changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog.md), [A2A](https://aaif.io/blog/a2a-joins-aaif), [n8n FAQ](https://docs.n8n.io/n8n-community-license/community-license/license-faq.md)
- **Observability and evals:** [Langfuse v3→v4](https://langfuse.com/self-hosting/upgrade/upgrade-guides/upgrade-v3-to-v4), [Langfuse pricing](https://langfuse.com/pricing), [judge reporting](https://arxiv.org/abs/2511.21140), [GEPA](https://proceedings.iclr.cc/paper_files/paper/2026/hash/0e9e708b6f48e14fd0ac29e167413f76-Abstract-Conference.html)
- **Security:** [Unit 42](https://unit42.paloaltonetworks.com/ai-agent-prompt-injection/), [adaptive attacks](https://arxiv.org/abs/2510.09023), [Rule of Two](https://ai.meta.com/blog/practical-ai-agent-security/), [TanStack](https://tanstack.com/blog/npm-supply-chain-compromise-postmortem)
