# 02 · Ad-platform APIs, ad libraries and data-use rules

As of 2026-12-28. Every tag links to its source:
**P** = primary page opened in this session · **S** = secondary page, or only search-result text of an official page · **U** = my inference or estimate.

## 1. Key findings that change architecture decisions

1. **On Meta, whose ad account it is sets your timeline.** Standard access to `ads_read` is enough for ad accounts you own; other people's accounts need Advanced access ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization)), which means Business Verification ([P](https://developers.facebook.com/docs/graph-api/overview/access-levels)) and App Review. An app and its system user must belong to the same business ([P](https://developers.facebook.com/docs/business-management-apis/system-users/overview)). For the pilot, create both inside the advertiser's own business portfolio and start the review of your SaaS app in parallel (U). Such an app starts in the Limited tier, which Meta reserves for development, not live advertisers ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization)). It is a bridge, not the product.
2. **Connect Google first.** Developer tokens stopped on 2026-09-09; access now belongs to a Google Cloud project. Explorer access, mostly granted automatically, allows 2,880 operations a day on live accounts ([P](https://developers.google.com/google-ads/api/docs/api-policy/access-levels)).
3. **On Meta, analyse ads, not assets.** Dynamic-creative asset breakdowns return only impressions, clicks, spend, reach, actions and action values ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/breakdowns)). ThruPlays and the retention curve are not among them, and the flexible-format page documents no reporting ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/flexible-ad-format.md)). Ask media buyers to test one creative per ad (U).
4. **No official API documents coverage of commercial ads shown only in Ukraine.** Meta's Ad Library API returns non-political ads only if they reached the EU ([P](https://developers.facebook.com/docs/graph-api/reference/ads_archive/)). TikTok's covers the EEA, UK, Switzerland and Brazil ([P](https://developers.tiktok.com/docs/en/commercial-content-api-supported-countries)); Google's dataset covers the EEA, Türkiye and Brazil ([P](https://storage.googleapis.com/ads-transparency-center/api-data/README.txt)). Test one lead in week 1: Meta's own MCP server has an `ads_library_search` tool whose country coverage is not stated ([P](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-ad-creation-and-management.md)).
5. **Treat each client's Meta data as sealed.** By default you may not train pooled models or build benchmarks across clients, even on anonymised data (section 3). Tenant isolation has to cover features, embeddings, models and caches, not only tables (U).
6. **Never host a Google Ads proxy.** Google bans hosted wrappers, including MCP servers, that only re-expose Google Ads. It also forbids API users to buy scraped data ([P](https://support.google.com/adspolicy/answer/6169371?hl=en)); I read that as covering vendor copies of its Transparency Center (U).
7. **Ingest through the direct APIs, not MCP.** Meta documents no read-only mode for its MCP server ([P](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-rules-best-practices)) or its CLI ([P](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-cli/ads-cli-overview.md)). The dependable guard is a token without `ads_management` (U).
8. **Backfill immediately, then snapshot daily.** Meta goes back 37 months, or 13 for unique counts with breakdowns ([P](https://developers.facebook.com/blog/post/2025/10/16/ads-insights-api-metric-availability-updates/)). Google keeps daily data for 37 months ([P](https://developers.google.com/ads/blog/posts/2026/05/new-data-retention-policy-for-google)). AppLovin's asset report reaches back 45 days ([P](https://support.applovin.com/en/growth/promoting-your-apps/api/asset-reporting-api)). Meta's figures settle only after 28 days ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/best-practices)), so re-pull the last 28 days every night.
9. **2026 broke Meta's time series.** The 7- and 28-day view windows vanished on 12 January ([P](https://developers.facebook.com/blog/post/2025/10/16/ads-insights-api-metric-availability-updates/)). Click conversions now need a link click: announced in March ([S](https://ppc.land/meta-rewrites-click-attribution-rules-finally-aligning-with-google-analytics/)), with an Ads Manager notice for 5 November ([S](https://sociallyin.com/blog/meta-attribution-changes/)). Store the attribution setting, API version and pull time with every row, and treat CRM orders as the truth (U).
10. **For Shopping and catalogue ads, the creative is the product feed.** Google reports them per product ([P](https://developers.google.com/google-ads/api/docs/shopping-ads/reporting)); Meta fills a template from the catalogue at delivery ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/advantage-catalog-ads/get-started)). Snapshot titles, images and prices daily, or past results cannot be explained (U). Use Merchant API v1: the Content API was shut on 2026-08-18 ([P](https://developers.google.com/merchant/api/latest-updates)).
11. **Copy media when you import it.** Meta's image `url` is temporary ([P](https://developers.facebook.com/docs/marketing-api/reference/ad-image/)). Its video node exposes the file as `source` ([P](https://developers.facebook.com/docs/graph-api/reference/video/)), but listing an account's videos can fail without Page permissions ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-account/advideos)). TikTok preview links last 6 hours ([S](https://business-api.tiktok.com/portal/docs/search-for-videos/v1.3)). Keep a manual upload path (U).
12. **Check the product category before building a connector.** TikTok bars police and military gear, including uniforms, vests and boots ([P](https://ads.tiktok.com/help/article/tiktok-ads-policy-dangerous-products-or-services?lang=en)); Google bars guns and functional gun parts ([P](https://support.google.com/adspolicy/answer/6014299?hl=en)). A seller of tactical goods may have no TikTok data to import (U).

## 2. Tables

### 2A. Own-account sources

No official page I opened mentions an API fee.

| Source | Creative-level data | Access | Limits | Lead time |
|---|---|---|---|---|
| **Meta Marketing API** v27.0, 4 Nov 2026 ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog)) | Per ad: table 2B. Per asset: basic metrics | Own accounts: Standard. Clients': Advanced, plus the higher-limit Full tier | `ads_insights` per account per hour: 600 (Limited tier) or 190,000 (Full), plus 400 × active ads ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/overview/rate-limiting)) | Own: days. Clients': 3–6 weeks (U) |
| **Google Ads API** v26.3, 9 Dec 2026 ([P](https://developers.google.com/google-ads/api/docs/sunset-dates)) | PMax: cost, conversions, value per asset ([P](https://developers.google.com/google-ads/api/performance-max/asset-reporting)). Demand Gen and search ads: `ad_group_ad_asset_view`, no quartiles listed ([P](https://developers.google.com/google-ads/api/fields/v26/ad_group_ad_asset_view)). Quartiles: `video` ([P](https://developers.google.com/google-ads/api/fields/v26/video)). Shopping: per product, with image link | Cloud project + OAuth. Basic access needs brand verification | Operations/day: 2,880 Explorer, 15,000 Basic, unlimited Standard ([P](https://developers.google.com/google-ads/api/docs/api-policy/access-levels)) | Minutes to ~2 weeks |
| **TikTok API for Business**, reporting v2.0, management v1.3 ([S](https://bundle.social/blog/tiktok-ads-api)) | Plays, 2 s and 6 s views, p25–p100, average play time ([S](https://business-api.tiktok.com/portal/docs/basic-reports-supported-metrics/v1.3)) | Company developer account + app review; no individuals ([S](https://bundle.social/blog/tiktok-ads-api)) | 10 requests/s at the basic level ([S](https://bundle.social/blog/tiktok-ads-api)) | ~1 week official; 1–2 months reported ([S](https://bundle.social/blog/tiktok-ads-api)) |
| **AppLovin Ads** | Per asset: impressions, clicks, CTR, cost; no installs ([P](https://support.applovin.com/en/growth/promoting-your-apps/api/asset-reporting-api)). Creative upload available ([P](https://support.applovin.com/en/growth/promoting-your-apps/api/axon-campaign-management-api)) | Dashboard key. Open to any business since 22 Jun 2026 ([P](https://applovin.com/en/blog/applovin-ads-now-open)) | 45-day look-back; management API 1,000 requests/min | Days (U) |
| **Unity Ads** | Per creative pack: installs, D0–D28 ROAS and retention ([P](https://docs.unity.com/en-us/oas-statistics/2.0.0.md)) | Statistics: service account. Creative upload: Unity must grant it ([P](https://docs.unity.com/en-us/oas-advertise/1.0.0.md)) | Statistics: 1 request/s, 30 per 30 min | Statistics: days (U). Upload: not published |
| **Mintegral** | Creative dimension, ~6 months, ≤7 days per query ([S](https://helpcenter.mintegral.com/en/docs/advanced-ad-delivery-report)) | Account key (U) | See left | Unknown |

- **Meta versions:** an old version is guaranteed at least 90 days ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/overview/versioning)); recent ones lasted about a year ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog)). Budget one upgrade a year (U).
- **Meta system-user tokens** either never expire or last 60 days; some businesses can only get the 60-day kind, so build refresh in ([P](https://developers.facebook.com/docs/marketing-api/system-users/install-apps-and-generate-tokens)).
- **TikTok in Ukraine:** ad tools returned from April 2025 ([S](https://dev.ua/en/news/tiktok-1745661652)), and TikTok publishes a Ukraine VAT page ([P](https://ads.tiktok.com/help/article/ukraine-vat)).
- **Unity has two management APIs.** Migrated organisations use the Unified Platform API; others get a 403 there and need the older one ([P](https://docs.unity.com/en-us/oas-unified-platform-advertiser-public/1.0.0.md)).

### 2B. Meta creative metrics

| Need | Field | Caveat |
|---|---|---|
| Hook rate | `actions` → `video_view`, the 3-second views ([P](https://developers.facebook.com/docs/marketing-api/reference/ads-action-stats/)) ÷ impressions | Computed, not native ([S](https://madgicx.com/glossary/3-second-video-plays)) |
| Hold rate | `video_thruplay_watched_actions` ([P](https://developers.facebook.com/docs/marketing-api/reference/ad-report-run/insights)) ÷ 3-second views | A 6-second ThruPlay option appeared in November; reporting effect unknown ([S](https://ppc.land/six-seconds-can-now-count-as-a-watched-video-ad-on-meta/)) |
| Retention curve | `video_play_curve_actions`: one bucket per second to 15 s, then wider, up to 60+ s ([P](https://developers.facebook.com/docs/marketing-api/reference/ad-account/insights/)) | Store the raw array |
| Completion | `video_p25…p100_watched_actions` (same page) | Includes viewers who skipped ahead |
| Rankings | `quality_ranking`, `engagement_rate_ranking`, `conversion_rate_ranking` | Reported: ≥500 impressions, not for dynamic ads ([S](https://www.relevantaudience.com/facebook-ads/meta-ads-relevance-diagnostics-quality-engagement-conversion-ranking/)). Poor model target (U) |
| Assets | `image_asset`, `video_asset`, `body_asset`, `title_asset`… | Basic metrics only |
| Newer media breakdowns | `media_asset_url`, `flexible_format_asset_type`, `gen_ai_asset_type`… | Listed without definitions; try them |
| Catalogue ads | Template + `product_set_id`, with a `product_id` breakdown | Off-Meta website conversions come back without the product ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/breakdowns)) |

Shorter windows apply to hourly data (13 months) and `frequency_value` (6 months) ([P](https://developers.facebook.com/blog/post/2025/10/16/ads-insights-api-metric-availability-updates/)).

### 2C. Official competitor-ad sources

| Source | Covers | Returns | Access and limits |
|---|---|---|---|
| **Meta Ad Library API** | All ad types that reached the EU; elsewhere political only | Texts, dates, page, platforms, EU reach, payer. Media only behind a snapshot link ([P](https://developers.facebook.com/docs/graph-api/reference/archived-ad/)) | Identity check, a few days; free ([S](https://www.shortsintel.com/guides/meta-ad-library-api.md)). Throttled at an unpublished rate |
| **TikTok Commercial Content API** | EEA, UK, Switzerland, Brazil | Video and image URLs, dates, reach ([P](https://developers.tiktok.com/docs/en/commercial-content-api-query-ads)) | Public can apply; answer within 2 working days ([P](https://developers.tiktok.com/products/commercial-content-api)). Terms limit use to ad-risk research and bar commercial use without written consent ([P](https://www.tiktok.com/legal/page/global/tik-tok-developer-terms-of-service/en)) |
| **Google Ads Transparency dataset** | EEA, Türkiye, Brazil, since March 2023 | Advertiser, format, dates, impression ranges, link ([P](https://storage.googleapis.com/ads-transparency-center/api-data/README.txt)). No text, landing page or media ([S](https://dev.to/ishemah/google-ads-transparency-has-no-api-and-its-bigquery-dataset-stops-at-the-eu-border-3k51)) | BigQuery or file download |
| **LinkedIn Ad Library API** | Extra detail for EU ads ([S](https://zenabm.com/blog/linkedin-ads-library-api.md)) | Impressions by country, targeting | Gated product |

By hand, a person can search all active Meta ads on the public Ad Library website ([S](https://transparency.meta.com/researchtools/ad-library-tools)); that is the fallback for Ukraine. TikTok Creative Center has no official API that I could find; vendors scrape it ([S](https://www.searchapi.io/tiktok-creative-center-api)).

### 2D. Third-party vendors

| Vendor | Price | Per 1,000 | Notes |
|---|---|---|---|
| SearchAPI | $40 for 10k to $500 for 250k searches ([P](https://www.searchapi.io/pricing)) | $4.00–2.00 (requests) | Meta: dates, images, videos, no reach ([P](https://www.searchapi.io/docs/meta-ad-library-api)). Its legal guarantee excludes how you use the data |
| ScrapeCreators | $47 for 25k to $497 for 500k credits ([P](https://scrapecreators.com/)) | $1.88–0.99 (requests) | Meta, TikTok, Google, LinkedIn. Country filter; dates and media; no EU reach field ([P](https://docs.scrapecreators.com/v1/facebook/adLibrary/search/ads)) |
| Apify (official actor) | By plan ([P](https://apify.com/apify/facebook-ads-scraper)) | $5.80–3.40 (ads) | Community actors reportedly cheaper |
| Foreplay API | $99 for 100k to $349 for 500k a month ([P](https://foreplay.co/api)) | $0.99–0.70 (ads) | Video, transcript, status. Redistribution terms not stated |
| Bright Data | Pay per record ([S](https://brightdata.com/products/web-scraper/facebook.md)) | ~$1.50 (records) | Sources disagree on price |
| Sensor Tower | No public price; API add-on reportedly $5–20k a year on a ~$74k median contract ([S](https://trysonar.app/blog/sensor-tower-api)) | n/a | Bought AppMagic in 2026 ([S](https://www.pocketgamer.biz/why-sensor-tower-acquired-rival-appmagic/)) |

**Ukraine:** I found no vendor that publishes a coverage figure. Before paying, compare a vendor's results with the public Ad Library website for about 50 Ukrainian advertisers (U).

**Legal posture:** Meta's terms ban automated access without permission, logged in or not ([P](https://www.facebook.com/legal/terms)), and name its APIs as the only permitted route ([P](https://developers.facebook.com/docs/development/terms-and-policies/automated-data-collection/)). In *Meta v. Bright Data* (January 2024) a US court found the terms of that time did not cover logged-off scraping ([S](https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued)); the terms changed on 1 January 2025. I found no documented case of an ad account banned for buying library data, which does not prove it is safe. Keep vendor access away from every client's Business Manager (U).

### 2E. Official MCP servers and CLI

| Tool | Writes | Read-only option | Sign-in |
|---|---|---|---|
| **Meta Ads MCP**, open to any developer app since 16 Jul 2026 ([P](https://developers.facebook.com/blog/post/2026/07/16/meta-ads-mcp-server/)) | Creates objects PAUSED; activation is a separate tool ([P](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-tools-ad-creation-and-management.md)) | None documented. A deny-all rule blocks every agent action, but not every business can use rules yet ([P](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-rules-best-practices)). Defaults reportedly allow everything ([S](https://www.jonloomer.com/meta-ads-ai-connectors-security-controls/)) | `ads_mcp_management` + `ads_read` or `ads_management` ([P](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-get-started)) |
| **Meta Ads CLI** | Create, update, delete | None documented | System-user token; macOS or Linux only ([P](https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-cli/setup/get-started.md)), so WSL on Windows (U) |
| **Google Ads MCP**, self-hosted ([P](https://developers.google.com/google-ads/api/docs/developer-toolkit/mcp-server)) | Assets, labels, negatives after confirmation; no budgets or campaigns | Yes, in its config file | Your Cloud project |
| **TikTok MCP** ([P](https://ads.tiktok.com/resources/help/article/about-tiktok-for-business-mcp-server?lang=en)) | Yes, ~400 tools | Not stated | TikTok login; no developer app |
| **AppLovin MCP** ([S](https://support.applovin.com/en/growth/introduction/applovin-mcp)) | Limited beta | Yes, a read-only flag | Allow-list |

### 2F. Joining ad → lead → CRM order

| Platform | IDs in the URL | Click ID | Sending results back |
|---|---|---|---|
| Meta | `{{campaign.id}}`, `{{adset.id}}`, `{{ad.id}}`. Name macros keep the first published name ([P](https://developers.facebook.com/documentation/ads-commerce/instagram/ads-api/guides/url-tags-for-tracking.md)) | `fbclid`, sent as `fbc`; never hash or lowercase it ([S](https://developers.facebook.com/documentation/ads-commerce/conversions-api/parameters/fbp-and-fbc)) | Conversions API: same `event_id` and `event_name` as the pixel, 48-hour window ([P](https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events)) |
| Google | `{campaignid}`, `{adgroupid}`, `{creative}`. PMax offers `{assetgroupid}`, not an ad ID ([P](https://support.google.com/google-ads/answer/6305348?hl=en)) | `gclid`. `click_view` maps it to an ad for 90 days, one day per query ([P](https://developers.google.com/google-ads/api/fields/v26/click_view)) | New integrations must use the Data Manager API since 15 Jun 2026 ([P](https://developers.google.com/ads/blog/posts/2026/05/changes-to-offline-click-conversion)) |
| TikTok | `__CAMPAIGN_ID__`, `__AID__` (ad group), `__ADID_V2__` (ad), documented for Smart+ ([S](https://ads.tiktok.com/help/article/about-reporting-for-the-upgraded-smart-experience)) | `ttclid`, up to 1,000 characters ([S](https://business-api.tiktok.com/portal/docs/send-tiktok-click-id-ttclid/v1.3)) | Events API |

Lead forms and WhatsApp chats never touch the site. Take `ad_id` from the Meta lead record ([S](https://developers.facebook.com/documentation/ads-commerce/marketing-api/guides/lead-ads/retrieving)), and `source_id` plus `ctwa_clid` from the WhatsApp webhook ([S](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/text/)).

Attach ad IDs to orders, but do not build customer profiles from Meta data: Developer Policies 10.7e forbids it ([P](https://developers.facebook.com/devpolicy/)). Show three figures side by side and never merge them (U): platform-reported conversions, CRM revenue matched by click ID, and total revenue ÷ total ad spend.

### 2G. Lead times and order of integration

| # | Step | Official time | Plan (U) |
|---|---|---|---|
| 1 | Google: Explorer → brand verification → Basic | Minutes when automated; appeal 2–3 business days ([P](https://developers.google.com/google-ads/api/docs/api-policy/brand-verification)) | Days 1–3 |
| 2 | Meta: app and `ads_read` system user in the pilot advertiser's portfolio | Standard access is automatic | Days 1–3 |
| 3 | Meta Ad Library identity check | A few days ([S](https://www.shortsintel.com/guides/meta-ad-library-api.md)) | Week 1 |
| 4 | Meta Business Verification → App Review → Full tier | ≤14 business days ([S](https://www.facebook.com/business/help/2058515294227817)); ~1 week ([P](https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/submission-guide)). The Full tier first needs ≥500 successful calls in 15 days and <15% errors ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization)) | Start in week 1; 3–6 weeks |
| 5 | Google OAuth scope verification; Standard access | ≤10 days ([P](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)); ~10 business days ([P](https://developers.google.com/google-ads/api/docs/api-policy/access-levels)) | Before outside clients |
| 6 | TikTok developer account, then app | ~3 ([S](https://business-api.tiktok.com/portal/docs/register-as-a-developer/v1.3)) + 2–3 business days ([S](https://business-api.tiktok.com/portal/docs/create-a-developer-app/v1.3)) | 1–2 months |
| 7 | AppLovin and Unity reporting | Not published | When a mobile-app client signs |
| 8 | Write permissions | A separate review per permission | After read-only is stable |

Pilot apps in advertisers' portfolios will not earn your SaaS app its 500 calls: run that app against your own test ad account (U). Meta no longer requires Access Verification for Tech Providers, but Business Verification and App Review remain ([P](https://developers.facebook.com/blog/post/2026/10/09/retiring-access-verification-for-tech-provider-apps/)). For Ukrainian firms and sole proprietors, a state-register extract is the reported document ([S](https://support.wati.io/en/articles/11463208-meta-business-verification-required-documents-by-country)).

## 3. Is this use of platform data allowed?

Sources: Meta Developer Policies §10, updated 1 Dec 2026 ([P](https://developers.facebook.com/devpolicy/)); Meta Platform Terms ([P](https://developers.facebook.com/terms/dfc_platform_terms/)); Google Ads Developer Policies ([P](https://support.google.com/adspolicy/answer/6169371?hl=en)); Google API User Data Policy ([P](https://developers.google.com/terms/api-services-user-data-policy)). None of them mentions training ML models, so the ML rows are my reading of the purpose limits. Not legal advice.

| Use | Meta | Google Ads |
|---|---|---|
| Analytics for the same client | **Yes**, to assess and optimise that advertiser's campaigns (10.7a–b) | **Yes** |
| ML model for one client on its own data | **Probably**, if it serves that client's Meta campaigns (5.b, 10.7b) (U) | **Probably**, as a feature the client sees (Limited Use) (U) |
| Pooled model or benchmark across clients | **No by default.** Providers may act only for each client's purpose and must keep clients apart (5.b, 10.7g). Platform Data includes data "anonymized, aggregated, or derived" (12.l) | **Not without written client consent**, and doubtful even then: Limited Use also covers aggregated and derived data |
| Sending data to an LLM provider | **Yes, as a service provider** with prior written terms: works only for you, deletes afterwards (5.a). Choose API terms that exclude training (U) | **Yes, with the client's written consent** to disclose account data |
| One report or model across platforms | Show Meta separately (10.6b); do not mix its data with campaigns elsewhere (10.7d). I read that as covering cross-platform models too (U) | Blended totals are fine if Google's own figures are easy to reach |
| Showing or selling data to others | **No** (3.a, 10.7f) | Written consent |
| Your staff reading client data | Only as part of serving that client (5.b) (U) | Only with the client's agreement to view specific items, or for security, legal duties or aggregated internal operations (Limited Use) |
| Retention and exit | Delete when no longer needed, when the product stops or when Meta asks (3.d) | Client can leave within 3 business days; explain how to delete data |

- **A conflicting Meta signal on pooling.** The Permissions Reference lets apps use aggregated, de-identified insights to improve themselves ([P](https://developers.facebook.com/docs/permissions)), but Platform Terms 11.c says the stricter term wins. Ask Meta in writing before building on it.
- **Limited Use** covers scopes Google classes as sensitive; the Ads scope is reported to be one ([S](https://support.google.com/cloud/answer/15549945)).
- **TikTok is unresolved.** Its Business Products (Data) Terms govern the advertiser APIs ([P](https://ads.tiktok.com/resources/help/article/tiktok-advertiser-tools-and-related-terms)) but sit behind a login. Assume Meta's limits until you have read them.
- **From 3 February 2027**, whoever buys Meta ads for a client must disclose on request the Meta spend separately from fees, the fee structure and campaign reporting ([P](https://developers.facebook.com/blog/post/2026/04/28/updating-our-transparency-requirements-for-ad-buying-solutions/)).
- **Google's Required Minimum Functionality** applies only at Standard access. Reporting-only tools have their own subset; internal tools are exempt ([P](https://developers.google.com/google-ads/api/docs/api-policy/rmf)).

## 4. Recommendations

**MVP**
- Read-only connectors for Google Ads and Meta over the direct APIs.
- Nightly async Insights at ad × day for the last 28 days. Keep the raw response.
- Full backfill in week 1.
- For each ad, a versioned creative snapshot: spec, `degrees_of_freedom_spec` (automatic enhancements) and media in your own storage.
- Daily product-feed snapshot.
- URL template with IDs, click-ID capture and the CRM join.
- Competitors: Meta Ad Library API for EU-reaching ads, then the `ads_library_search` test. Add one vendor behind an adapter only if both miss Ukraine.
- Client contract: written consent to disclose Google data to named sub-processors, including the LLM vendor.
- LLM vendor contract: works only for you, no training on your inputs, deletion at the end.

**Advanced**
- PAUSED drafts on Meta through `ads_management`, with human approval and an audit log.
- TikTok reporting; writes only through the upgraded Smart+ endpoints.
- AppLovin and Unity reporting, then creative upload.
- CRM results back through Conversions API and Data Manager API.
- MCP as an optional interface the client runs with its own credentials.

**Research Lab**
- Per-tenant creative models that rank ads within one account and period instead of predicting absolute ROAS.
- Retention curves aligned with the scene timeline.
- Meta's `incrementality` attribution value ([P](https://developers.facebook.com/docs/marketing-api/reference/ads-action-stats/)) as an extra label.
- Cross-client learning only on your own, licensed or synthetic data, or after written platform approval. Ad Library API results probably count as Platform Data too (U).

## 5. Traps and myths

- **PAUSED is not universal.** AppLovin ignores the status field when a campaign is created ([P](https://support.applovin.com/en/growth/promoting-your-apps/api/axon-campaign-management-api)), and Unity's pages do not state the default. Test with a minimal budget first.
- **The uploaded creative is not always the delivered one.** Since v27, Meta may add catalogue products by default ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog/version27.0)).
- **PMax is no longer a black box, but do not add its assets up.** Every asset in a converting ad gets full credit ([S](https://support.google.com/google-ads/answer/15235796?hl=en)).
- **An empty response may be a switch.** Since 6 August three Meta breakdowns, including `frequency_value`, return nothing until enabled in Ads Manager ([P](https://developers.facebook.com/documentation/ads-commerce/marketing-api/out-of-cycle-changes/occ-2026)).
- **Shopping data jumps on 15 June 2026.** From then the product view includes all PMax networks ([P](https://developers.google.com/google-ads/api/docs/shopping-ads/reporting)).
- **The Bright Data ruling is not a licence** (section 2D).
- **TikTok tutorials are ageing fast.** The sandbox was due to close on 1 December; TikTok points to a test account in production instead ([S](https://business-api.tiktok.com/portal/docs/sandbox-accounts/v1.3)). From 1 January 2027 the API stops creating manual sales, app and lead campaigns, except Search ([S](https://business-api.tiktok.com/portal/docs/whats-new/v1.3)).
- **Google connections that die after a week.** An external OAuth app left in Testing status gets refresh tokens that expire in 7 days ([P](https://developers.google.com/identity/protocols/oauth2)).
- **Google tutorials that start with a developer token are obsolete.**

## 6. Could not verify

The first four need only test calls with a real account:

- **Meta access without App Review.** The authorization page says Standard access is enough for your own accounts, but the system-user page says the app must pass App Review for the permissions involved. For a client account shared with your business, the docs point to Advanced access. Test both on day 1.
- **`ads_library_search`:** answered by a test on 28 December 2026. It covers ads that Ukrainian shops run in Ukraine. By page ID it lists the active ads, 50 newest at most; by name or website it found 4 of 10 known advertisers. Fields: ID, page, headline, start date, link. No image, body text, landing page or end date. Its description rules out bulk extraction.
- **3-second views per asset.** They may arrive inside `actions` when broken down by `video_asset`.
- **PMax clicks in `click_view`.** The page does not mention PMax.

The rest need other sources:

- **UK commercial ads in Meta's API.** UK fields are documented; coverage is not.
- **Meta's rules on tactical goods.** The policy page did not load. A search excerpt says vests, holsters and military clothing are allowed for adults ([S](https://transparency.meta.com/policies/ad-standards/restricted-goods-services/weapons-ammunitions-explosives)).
- **TikTok developer pages** did not load as text, so those facts come from search excerpts.
- **Full-tier threshold.** The current page says 500 calls; other Meta pages still say 1,500.
- **Click-attribution dates** come from trade press, not Meta.
- **Google Transparency Center terms** did not load.
- **AppLovin:** MCP pages returned 404; MAX reporting was not checked.

## 7. Sources

Every tag above links to its page. Read these in full before you build:

- **Meta access:** [authorization and tiers](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization), [App Review guide](https://developers.facebook.com/documentation/resp-plat-initiatives/individual-processes/app-review/submission-guide), [rate limits](https://developers.facebook.com/documentation/ads-commerce/marketing-api/overview/rate-limiting)
- **Meta data:** [Insights fields](https://developers.facebook.com/docs/marketing-api/reference/ad-account/insights/), [breakdowns](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/breakdowns), [2026 out-of-cycle changes](https://developers.facebook.com/documentation/ads-commerce/marketing-api/out-of-cycle-changes/occ-2026)
- **Meta rules:** [Developer Policies](https://developers.facebook.com/devpolicy/), [Platform Terms](https://developers.facebook.com/terms/dfc_platform_terms/)
- **Google:** [access levels](https://developers.google.com/google-ads/api/docs/api-policy/access-levels), [Developer Policies](https://support.google.com/adspolicy/answer/6169371?hl=en), [PMax assets](https://developers.google.com/google-ads/api/performance-max/asset-reporting), [user-data policy](https://developers.google.com/terms/api-services-user-data-policy)
- **TikTok:** [API changes](https://business-api.tiktok.com/portal/docs/whats-new/v1.3), [Commercial Content API](https://developers.tiktok.com/products/commercial-content-api), [developer terms](https://www.tiktok.com/legal/page/global/tik-tok-developer-terms-of-service/en)
- **App networks:** [AppLovin campaigns](https://support.applovin.com/en/growth/promoting-your-apps/api/axon-campaign-management-api), [Unity statistics](https://docs.unity.com/en-us/oas-statistics/2.0.0.md)
