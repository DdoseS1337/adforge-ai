# 13 — Market data: Apify, alternatives and official sources

As of 2026-12-28. **[P]** = primary page opened; **[S]** = secondary source; **[U]** = unverified or my inference. Vendor pages count as primary for their own prices. USD, before VAT; month = 4.33 weeks. Not legal advice.

> **Correction by the coordinator, 2026-12-28.** This note recommends buying Google Shopping and Google ads data from SERP vendors. The Google Ads Developer Policies list "Scraping Google Search or purchasing scraped data" among use cases that are not allowed for users of the Google Ads API ([page](https://support.google.com/adspolicy/answer/6169371?hl=en), opened twice). AdForge depends on that API, so every Google SERP, Shopping, Maps and Transparency Center route below is **blocked until Google answers in writing**. The decision that applies is in [10-ad-data-strategy.md](../10-ad-data-strategy.md), section 4. Meta also names its own APIs as the only permitted programmatic route, so the Ad Library Actors need the owner's explicit approval.

## 1. Key findings

1. **Use Apify for landing pages, reviews and Ukrainian marketplaces, not for the Google Shopping shelf or bulk ad libraries.** Its Actors bill per item; search APIs bill per page of items. Shopping Actors cost $1.12–5.00 per 1,000 products [[P]](https://apify.com/khadinakbar/google-shopping-scraper) [[P]](https://apify.com/burbn/google-shopping-scraper); DataForSEO charges $0.001 for a page of up to 40 [[P]](https://dataforseo.com/pricing/merchant/google-shopping-api). For 500 queries a week that is $129–433 against $2–40 a month (§4). I found no Shopping-tab Actor maintained by Apify itself [U].
2. **Letting a vendor handle the blocks moves the engineering; it may not move the legal exposure.** On 31 July 2026 a New York federal court let DMCA §1201(a)(1) claims proceed against Perplexity as a *customer* of SerpApi: that provision reaches whoever uses the tool [[P]](https://storage.courtlistener.com/recap/gov.uscourts.nysd.651592/gov.uscourts.nysd.651592.104.0.pdf). On 2 December it sustained similar claims against Oxylabs [[P]](https://storage.courtlistener.com/recap/gov.uscourts.nysd.651592/gov.uscourts.nysd.651592.204.0.pdf). Both are pleading-stage rulings, not findings of liability.
3. **Amazon is a hard fork.** Amazon's API policy tells SP-API developers not to use outside services that sell data taken from Amazon's sites, and not to aggregate data across sellers [[P]](https://sellercentral.amazon.com/mws/static/policy?documentType=AUP&locale=en_US). If the SaaS registers for SP-API, it should not run Amazon Actors.
4. **Etsy: do not scrape.** Terms effective 16 December 2026 treat bots as use of the service and require permission for listed AI uses of marketplace data [[S]](https://www.thefashionlaw.com/who-controls-retail-data-in-the-ai-era-inside-etsy-new-terms/). Tenants' shops are at stake.
5. **Organic Google results are now unreliable for bots; Shopping results still hold up.** Nozzle judged 22.3% of its Ukrainian SERPs altered since September 2026, while the Shopping and ad sections stayed at baseline [[P]](https://nozzle.io/research/poisoned-google-serps/). It tracked web results pages, not the Shopping tab [U]. Never form a hypothesis from one organic snapshot.
6. **Merchant Center offers free Ukrainian demand data.** Its popular-products report covers Ukraine, but may not be resold or aggregated across businesses [[P]](https://support.google.com/merchants/answer/9712881?hl=en). Store it per tenant. Price benchmarks need a valid GTIN [[P]](https://support.google.com/merchants/answer/9626903?hl=en), so handmade or unbranded goods get none.
7. **Meta's official API does not return Ukraine-only commercial ads**; ads that never reached the EU appear only if political or social [[P]](https://developers.facebook.com/docs/graph-api/reference/ads_archive/). Two paid routes fill the gap. Apify's Actor bills $3.40–5.80 per 1,000 ads [[P]](https://apify.com/apify/facebook-ads-scraper). SearchAPI bills per search, lists Ukraine with all ad types [[P]](https://www.searchapi.io/docs/parameters/meta-ad-library/country) and shows 30 ads in its sample response [[P]](https://www.searchapi.io/meta-ad-library-api): about $0.13 per 1,000 ads if that page size holds [U].
8. **Competitors' Google ads are partly visible too.** Google's Ads Transparency Center lists ads by advertiser or website [[P]](https://support.google.com/adspolicy/answer/13733850). SearchAPI lists Ukraine as a region [[P]](https://www.searchapi.io/docs/parameters/google-ads-transparency-center/region), offers a Google Shopping filter and returns days shown [[P]](https://www.searchapi.io/docs/google-ads-transparency-center-api).
9. **Ukrainian Actors exist but are fragile.** Those I opened for Rozetka, Prom, Hotline, OLX and Epicentr have 1–99 total users and no ratings (§2.2).
10. **Apify's terms leave the risk with you.** Customers are solely responsible for legality, and uptime is not guaranteed unless agreed [[P]](https://docs.apify.com/legal/general-terms-and-conditions). Community developers owe no maintenance [[P]](https://docs.apify.com/legal/actor-terms-and-conditions.md).
11. **Judge creatives on sales, not clicks.** In a preprint covering 800,000+ search events, visually distinct products won more clicks, but the extra clicks converted 5–7% less often [[P]](https://arxiv.org/abs/2608.21691).

## 2. Sources

### 2.1 Apify platform

- **Plans:** Free $0 (includes $5), Starter $19, Scale $199, Business $999. The fee is prepaid usage and expires monthly. By default services pause when it runs out; the limit can be raised to at most $100 / $1,000 / $5,000 [[P]](https://apify.com/pricing).
- **Units (Free / Starter / Scale / Business):** compute unit $0.20 / 0.20 / 0.16 / 0.13; residential proxy $8 / 8 / 7.5 / 7 per GB; SERP proxy $2.5 / 2.5 / 2 / 1.7 per 1,000 [[P]](https://apify.com/pricing).
- **Integration:** TypeScript client (Node ≥22.15) [[P]](https://docs.apify.com/api/client/js/docs); Python client and cron schedules, 10 Actors + 10 tasks each [[P]](https://docs.apify.com/platform/schedules); webhooks with 11 retries over ~32 hours and possible duplicates [[P]](https://docs.apify.com/platform/integrations/webhooks/actions).
- **MCP server:** `mcp.apify.com`, 20 requests/s, spend cap per call via `maxTotalChargeUsd` [[P]](https://docs.apify.com/platform/integrations/mcp).
- **Quality signals:** Apify tests Store Actors daily; repeated failure means "under maintenance", then deprecation [[P]](https://docs.apify.com/academy/actor-marketing-playbook/store-basics/how-store-works). My threshold [U]: production only if labelled Apify, or ≥1,000 users and ≥98% success.

### 2.2 Apify Actors

Prices per 1,000 results. "From" is the top-plan price. Signals = rating / total users / run success. "Apify*" = the Store shows "(Apify)" beside the publisher. All rows [P], linked.

| Dataset | Actor | Maintainer | Price | Signals | Fields and limits |
|---|---|---|---|---|---|
| Google Shopping | [khadinakbar](https://apify.com/khadinakbar/google-shopping-scraper) | Community | $1.80 Free → $1.12, plus usage | – / 86 / 100% | Price, old price, merchant, rating, delivery, image, sponsored flag; Ukraine not named |
| Google Shopping | [automation-lab](https://apify.com/automation-lab/google-shopping-scraper) | Community | $3.40 → $2.72 | – / 1,244 / 98.9% | 21 fields, optional seller offers; Ukraine not named |
| Google Shopping | [burbn](https://apify.com/burbn/google-shopping-scraper) | Community | $5.00 | 5.0 / 1,304 / 99.9% | Offers, variants; claims any ISO country |
| Google SERP + ads | [google-search-scraper](https://apify.com/apify/google-search-scraper) | Apify | from $1.80 per 1,000 pages | 4.72 / 265k / 100% | `organicResults`, `paidResults`, `paidProducts`; `countryCode` |
| Google Trends | [google-trends-scraper](https://apify.com/apify/google-trends-scraper) | Apify | from $3.00 | 4.21 / 25k / 99.8% | Timeline, regions, related queries |
| Meta Ad Library | [facebook-ads-scraper](https://apify.com/apify/facebook-ads-scraper) | Apify | $5.80 / 5.00 / 4.20 / 3.40 | 4.09 / 68k / 99.8% | Start/end dates, creatives, landing URL; reach and spend often null |
| Google Ads Transparency | [silentflow](https://apify.com/silentflow/google-ads-transparency-scraper) | Community | from $0.80 | – / 32 / 100% | First/last shown, landing page, Shopping filter; Ukraine not named |
| TikTok top ads | [lergassy](https://apify.com/lergassy/tiktok-top-ads-scraper) | Community | $1.50 → $1.05 | – / 62 / 100% | 28 markets, Ukraine unconfirmed; CTR only as rank |
| TikTok posts | [tiktok-scraper](https://apify.com/clockworks/tiktok-scraper) | Apify* | from $1.70 | 4.79 / 443k / 98.3% | Posts, engagement, ad flags |
| Instagram | [instagram-scraper](https://apify.com/apify/instagram-scraper) | Apify | $2.70 / 2.30 / 1.90 / 1.50 | 4.58 / 556k / 100% | Logged-out view only |
| Facebook pages | [facebook-posts-scraper](https://apify.com/apify/facebook-posts-scraper) | Apify | $5.00 Free, $4.00 Starter | 4.73 / 166k / 100% | Posts, reactions, Ad Library page ID |
| YouTube | [youtube-scraper](https://apify.com/streamers/youtube-scraper) | Apify* | $4.00 Free, from $2.40 | 4.04 / 233k / 99.4% | Metadata, optional subtitles, comments |
| Amazon products | [amazon-crawler](https://apify.com/junglee/amazon-crawler) | Apify* | from $3.00 | 4.27 / 39k / 99.5% | Price, seller, rank; see finding 3 |
| Amazon reviews | [amazon-reviews-scraper](https://apify.com/junglee/amazon-reviews-scraper) | Apify* | from $3.00 | 3.01 / 22k / 99.8% | About 100 reviews per star rating |
| Etsy | [etsy-scraper](https://apify.com/automation_craft/etsy-scraper) | Community | Listings $1.19 → 0.85; reviews $0.53 → 0.38 | – / 11 / 100% | See finding 4 |
| Trustpilot | [casper11515](https://apify.com/casper11515/trustpilot-reviews-scraper) | Community | $0.70 → $0.45 | 4.06 / 3,111 / 97.1% | Returns reviewer name and country |
| Google Maps reviews | [google-maps-reviews-scraper](https://apify.com/compass/google-maps-reviews-scraper) | Apify* | from $0.30 (Starter ≈$0.45, derived) | 4.87 / 81k / 99.9% | Reviewer identity can be switched off |
| Generic e-commerce | [e-commerce-scraping-tool](https://apify.com/apify/e-commerce-scraping-tool) | Apify | Product $6.00 → 0.50; review $2.00 → 0.40, plus surcharges | 4.31 / 18k / 99.9% | Shopify, WooCommerce, Magento, PrestaShop, large marketplaces |
| Site → Markdown | [website-content-crawler](https://apify.com/apify/website-content-crawler) | Apify | Usage: ~$0.2 HTTP, $0.5–5 browser | 4.74 / 197k / 100% | Markdown, HTML, screenshots |
| Rozetka | [rozetka-price-search](https://apify.com/xidik_inc/rozetka-price-search) | Community | $1.50 | – / 12 / 100% | Max 60 per query; unofficial endpoints; needs Ukrainian residential proxy |
| Prom.ua | [prom-ua](https://apify.com/xmolodtsov/prom-ua) | Community | $2.00 → $1.70 | – / 30 / 99.5% | Price, sale price, seller, position |
| Hotline | [hotline-ua-scraper](https://apify.com/skipper_lume/hotline-ua-scraper) | Community | $1.50 → ~$0.90 | – / 17 / 100% | Per-shop offers, price-change flags |
| OLX | [olx-ukraine](https://apify.com/automation-lab/olx-ukraine-classifieds-scraper) | Community | $0.95 → $0.76 | – / 99 / 92.1% | Includes seller names |
| Epicentr | [epicentrk-ua-scraper](https://apify.com/jooah-code/epicentrk-ua-scraper) | Community | from $2.10 | – / 1 / 100% | Price, seller metrics |

### 2.3 Alternatives

| Provider | Per 1,000 Shopping queries | Ukraine | SLA / legal cover | Better than Apify when |
|---|---|---|---|---|
| DataForSEO | $1 (≤45 min) or $2 priority; ≤40 products each [[P]](https://dataforseo.com/pricing/merchant/google-shopping-api) | Not confirmed [U] | Claims 99.95%; $50 minimum deposit [[P]](https://dataforseo.com/dataforseo-vs-serpapi) | Scheduled shelf snapshots at volume |
| SearchAPI | $4 → $1 [[P]](https://www.searchapi.io/pricing) | `gl=ua` [[P]](https://www.searchapi.io/docs/parameters/google-shopping/gl); `hl=uk` in its Google language list [[P]](https://www.searchapi.io/docs/parameters/google/hl) | 99.9%; legal guarantee from the $100 plan, not covering your use of the data | You want shelf (organic and ads split [[P]](https://www.searchapi.io/docs/google-shopping)), Meta ads and Google ads on one per-search bill |
| SerpApi | $15 (5,000/month) → $5.50 (500,000) [[P]](https://serpapi.com/pricing) | `gl=ua` [[P]](https://serpapi.com/google-shopping-countries), `hl=uk` [[P]](https://serpapi.com/google-languages) | 99.95%; US Legal Shield from $150, excluding DMCA violations and downstream use [[P]](https://serpapi.com/legal) | You want a mature API; one page of ~40, no pagination [[P]](https://serpapi.com/google-shopping-api) |
| Serper | $1 → $0.30; Shopping credit cost unpublished [[P]](https://serper.dev/) | Country setting [U] | None published | Cheap prototypes |
| Bright Data | $1.50, or $1.30 on Scale; 5,000 free/month [[P]](https://brightdata.com/pricing/serp) | 195 countries; `gl`/`hl` [[P]](https://docs.brightdata.com/products/serp-api/fast-serp/shopping-search) | Premium SLA on Enterprise | Second source |
| Oxylabs | Google with JS $1.35 → $0.90; from $15/month [[P]](https://oxylabs.io/products/scraper-api/web/pricing) | Not stated | None on page | Organic and paid Shopping split [[P]](https://developers.oxylabs.io/scraping-solutions/web-scraper-api/targets/google/shopping/shopping-search); active defendant |
| Zyte | SERP $0.85 → $0.40; Shopping support unverified [[P]](https://www.zyte.com/pricing/) | [U] | None for the API on page | Difficult landing pages |
| ScraperAPI | $12.25 on Hobby (derived: 25 credits per request) [[P]](https://www.scraperapi.com/pricing/) | Needs the $299 plan | None on page | Rarely |
| Firecrawl | No Shopping; pages $0.75–1.27, JSON ×5 [[P]](https://www.firecrawl.dev/pricing) | n/a | – | Landing page → structured JSON |
| Crawlee | Free, Apache-2.0 [[P]](https://github.com/apify/crawlee) | Your proxies | You run the access yourself | Tenant-owned or consenting sites |

### 2.4 Official sources

| Source | Gives | Ukraine? | Conditions |
|---|---|---|---|
| Merchant API best sellers | Product/brand rank, relative demand, your stock status [[P]](https://developers.google.com/merchant/api/guides/reports/understand-the-market) | **Yes** in the UI report; same API coverage [U] | Eligibility check; tenant-only use |
| Merchant API price benchmark | Benchmark price per product | Not stated | GTIN |
| Sale-price suggestions | Suggested price, predicted effect | Not stated | Conversion reporting [[P]](https://support.google.com/merchants/answer/11916926?hl=en) |
| Merchant API competitive visibility | Competitor domains, overlap, higher-position rate, ads/organic ratio | Not stated | Sub-account or standalone only; ineligible accounts get empty rows [[P]](https://developers.google.com/merchant/api/guides/reports/explore-competitive-landscape) |
| Google Ads auction insights | Overlap, outranking share | UI only | API metrics marked not public [[P]](https://developers.google.com/google-ads/api/diff-tool/v26/versus-v25/diffs/full/common/metrics) |
| Google Ads Transparency Center | Competitors' ads by website, date, location | Web yes [U]; two vendors list it as region 2804 [[P]](https://serpapi.com/google-ads-transparency-center-regions) | Google's own API covers ads served in the EEA [[P]](https://support.google.com/adspolicy/answer/13733850) |
| Keyword Planner (Ads API) | Volumes, ideas | Yes [U] | Blocked at Explorer; needs Basic access [[P]](https://developers.google.com/google-ads/api/docs/api-policy/access-levels) |
| Google Trends API | 5 years, consistently scaled | [U] | Still alpha, by application [[P]](https://developers.google.com/search/apis/trends) |
| Search Console | The tenant's own queries | Yes [U] | Site ownership |
| Amazon Brand Analytics reports | Most-clicked products per search term with click and conversion share; items bought together [[P]](https://developer-docs.amazon/sp-api/docs/report-type-values-analytics) | No Ukrainian store; 18 others incl. US, UK, DE | Brand Registry plus Brand Analytics role |
| Amazon Customer Feedback API | Weekly review and return topics | No Ukrainian store; US, UK, FR, IT, DE, ES, JP [[P]](https://developer-docs.amazon/sp-api/docs/customer-feedback-api) | Brand Analytics or Selling Partner Insights role |
| Etsy Open API | Tenant's shop data, active listings | Yes [U] | Analytics and AI use reportedly need written authorisation [[S]](https://proxidize.com/blog/etsy-api-guide/) |
| Prom / Rozetka seller APIs | Own products and orders; no competitor prices found [[S]](https://anythingmcp.com/guides/prom-ua-to-mcp) [[S]](https://anythingmcp.com/guides/rozetka-to-mcp) | Yes | Seller token or login |
| TikTok Commercial Content API | EU ad records | **No** [[P]](https://developers.tiktok.com/docs/en/commercial-content-api-supported-countries) | Research application |
| TikTok Creative Center | Top ads, trends | [U] | Web only; no API found |
| Meta Ad Library API | Ads that reached the EU, plus political | **No** for local commercial ads | Finding 7 |

## 3. Legal risk

| Topic | Status, December 2026 | Design consequence |
|---|---|---|
| Google v. SerpApi | Dismissed 20 July and again 9 November: result pages without copyrighted content cannot support the claim, and for the rest Google had not adequately alleged that copyright owners authorised its anti-bot system [[P]](https://storage.courtlistener.com/recap/gov.uscourts.cand.461513/gov.uscourts.cand.461513.62.0.pdf). Withdrawn 17 December *without prejudice* [[P]](https://storage.courtlistener.com/recap/gov.uscourts.cand.461513/gov.uscourts.cand.461513.66.0.pdf) | Google can refile; keep SERP vendors swappable |
| Reddit v. SerpApi, Perplexity, Oxylabs | §1201(a) claims proceed; §1201(b), unfair-competition and unjust-enrichment claims dismissed. Oxylabs being Lithuanian did not end the case (finding 2) | Customers can be defendants; being outside the US is not a complete answer |
| Meta v. Bright Data | January 2024: Meta's terms did not cover logged-off scraping; Meta later dropped the suit [[S]](https://techcrunch.com/2024/02/26/meta-drops-lawsuit-against-web-scraping-firm-bright-data-that-sold-millions-of-instagram-records/) | Logged-out only |
| X v. Bright Data | Complaint dismissed May 2024 [[S]](https://natlawreview.com/article/x-corp-loses-battle-over-public-data-access); settlement in principle reported June 2025 [[S]](https://www.mlex.com/mlex/articles/2357003/x-corp-nears-settlement-with-bright-data-in-us-case-over-data-scraping) | No appellate precedent found |
| Database rights | EU: infringement requires harm to the maker's investment [[S]](https://www.twobirds.com/en/insights/2021/uk/cv-online-latvia-cjeu-complicates-the-enforcement-of-database-rights). Ukraine: 15-year right against extraction and reuse [[P]](https://nipo.gov.ua/wp-content/uploads/2025/06/Avtorske_pravo_bazy_MVS-Tolkachova-web.pdf), though one guide disputes that it matches the EU's [[S]](https://gpg-pdf.chambers.com/Intellectual-Property-2026/385/) | Sample; never mirror a Rozetka or Hotline catalogue |
| GDPR | EDPB scraping guidelines (July 2026, consultation draft, generative-AI focus): special-category data prohibited in principle, assessed case by case [[P]](https://www.edpb.europa.eu/news/edpb-sheds-light-on-anonymisation-and-web-scraping-for-generative-ai-and-adopts-final-version_en) | Drop reviewer identity at ingestion |
| Platform accounts | Amazon and Etsy rules (findings 3–4) | Never scrape with tenant logins, cookies or API keys |

**The practical line the sources point to:**

- Public, logged-out pages only.
- Collect facts (price, merchant, rank) rather than expressive content in bulk. The Google court rejected claims over pages with no copyrighted content; Reddit's survived because snippets of posts can be creative works [[P]](https://storage.courtlistener.com/recap/gov.uscourts.cand.461513/gov.uscourts.cand.461513.62.0.pdf). Product photos on the shelf may be protected too, so store URL, hash and embedding [U].
- Buyer guidance: get the vendor's access method in writing, check what the indemnity excludes, log queries and purpose, keep a second vendor [[S]](https://serp.fast/blog/serpapi-google-dismissal-reddit-survives-buyer-risk).
- The July opinion noted that Perplexity allegedly set when, how and at what scale collection ran. A scheduled monitor does much the same, so this exposure can be kept small, not designed away. Add no proxy or CAPTCHA tuning of your own [U].
- No re-publishing, and no competitor images as generation input [U].

## 4. Cost arithmetic

**(a) 500 queries weekly, top 40, Ukraine** = 2,167 queries and 86,667 products a month.

| Provider | Monthly | Assumption |
|---|---|---|
| DataForSEO | **$2.17** (priority $4.33) | One SERP per query; $50 deposit lasts ~23 months |
| Bright Data | $0 in free tier, else $3.25 | Results per request not published |
| Serper | ≈$8.33 | 2 credits per query [U]; $50 pack expires after 6 months |
| Oxylabs | $15 plan minimum | Usage would be $2.93 |
| SearchAPI | **$40**; $100 with legal guarantee | 10,000 or 35,000 searches; one page per query [U], two would still fit |
| SerpApi | $75; $150 with Legal Shield | 5,000 or 15,000 searches |
| ScraperAPI | $299 | Ukraine geotargeting |
| Apify Actors | $129 / $295 / $433 | khadinakbar / automation-lab / burbn; Starter or list price |

At 50 tenants with this load: DataForSEO ≈$108, the cheapest of these Actors ≈$6,460.

**(b) 200 competitors weekly.** Assumes 3 landing pages each (2,600 pages a month).

| Item | Monthly |
|---|---|
| Ad Library Actor, 30 newest ads per page (26,000 ads) | Starter $130, **above its $100 ceiling**; Scale $109; Business $88 |
| Same, 10 newest ads (8,667) | $43 / $36 / $29 |
| SearchAPI, one Meta Ad Library request per page (867 searches, 30 ads each [U]) | Fits the $40 plan from (a) |
| SearchAPI, one Google Ads Transparency request per domain (867 searches, up to 100 ads each) | Fits the same plan |
| Landing pages, Website Content Crawler | $0.5 (HTTP) to $13 (browser, upper bound) |
| Landing pages, Firecrawl | $19 Hobby, even with JSON (13,000 credits) |

**(c) 20,000 reviews, one-off**

| Source | Cost |
|---|---|
| DataForSEO Trustpilot [[P]](https://dataforseo.com/pricing/business-data/business-data-api-trustpilot-reviews-pricing) | $0.75 |
| DataForSEO Google Shopping reviews | $1.50 |
| Apify Google Maps reviews | ≈$9 (Starter) |
| Apify Trustpilot (casper11515) | ≈$12 (Starter) |
| Apify Amazon reviews | ≥$60, across at least 40 products; see finding 3 |

**MVP total ≈ $59 a month, excluding LLM processing:** SearchAPI $40 (3,900 of 10,000 searches: shelf, Meta ads, Google ads) plus Apify Starter $19, whose credit covers the landing pages and at least 13,000 Google Maps reviews. With SearchAPI's legal guarantee: $119.

## 5. Recommendations

### 5.1 Which data earns its cost

| Dataset | Creative use | Evidence |
|---|---|---|
| Review mining | Pains, objections, customer wording | Peer-reviewed: reviews at least match interviews for finding needs [[P]](https://dspace.mit.edu/handle/1721.1/124203) |
| Shelf images | Differ from nearest look-alikes | Strong for clicks, weaker for sales (finding 11) |
| Query-specific copy | Title and headline variants | Up to 9% higher CTR than templates [[P]](https://arxiv.org/abs/2506.17863) |
| Price/offer position | Choose a price, delivery or value hook | One old agency analysis [[S]](https://martech.org/advanced-google-shopping-price-proxy-quality-score-product-ads/) |
| Seasonality | Timing | Trends helps estimate current sales, not future ones [[S]](https://research.google/blog/predicting-the-present-with-google-trends/) |
| Ad longevity | Shortlist to study | Unproven: a 546-ad sample measured time only, without spend or results [[S]](https://www.shortsintel.com/statistics/meta-ad-longevity) |
| Landing-page claims | Message match, gaps | None found |

### 5.2 By tier

| Tier | Dataset → source | Why |
|---|---|---|
| **MVP** | Demand, price benchmark → Merchant API | Free, official, tenant-consented |
| | Shopping shelf, Meta ads, Google ads → SearchAPI | Ukraine documented for all three; one $40 plan |
| | Fallback for Meta ads → Apify `facebook-ads-scraper` | Maintained by Apify, widely used. Pilot both on 20 competitors before committing |
| | Landing pages → Apify `website-content-crawler` | Maintained by Apify, Markdown output |
| | Reviews → tenant's own first, then Google Maps with identity off | Lowest risk |
| **Advanced** | Shelf at volume → DataForSEO, once its locations endpoint returns Ukraine | $1 against $2–4 per 1,000 queries at this scale |
| | Second shelf vendor (SerpApi or Bright Data) | Failover and cross-checks |
| | Trends → Apify Actor; replace with the official API once admitted | Alpha has no public date |
| | Amazon → SP-API only, starting with Brand Analytics search terms | Finding 3 |
| | Keyword Planner; image-distinctiveness score | Better hypotheses |
| **Research Lab** | Hotline (per-shop offers), Prom, Rozetka, TikTok, YouTube Actors | Useful but fragile; internal until reviewed |
| | Apify MCP for ad-hoc agents | Restricted tools and spend cap |

### 5.3 Architecture contract (design proposals [U] unless marked)

- **Port:** `MarketDataPort.fetch(dataset, query, geo, lang, maxAge, budget)`, one adapter per vendor or Actor. Pin the Actor build.
- **Provenance per snapshot:** vendor, Actor and build, query, `gl`/`hl`, device, UTC time, raw-object key, parser version, cost, usage-rights class.
- **Freshness:** shelf and ads 7 days; landing pages re-parsed only when the hash changes; reviews 90 days. Share public shelf data across tenants; never Merchant or SP-API data.
- **Cost caps:** per run (`maxTotalChargeUsd`), per tenant per month, plus Apify's account limit as the last stop.
- **Webhooks:** acknowledge fast, queue, deduplicate, and reconcile by polling.
- **Breakage:** daily canary query per adapter; alert on row count, null rate and schema; circuit breaker; then serve the last good snapshot with its age shown. Even Apify's own SERP Actor cut depth to 3 pages on 17 December and restored it a day later [[P]](https://apify.com/apify/google-search-scraper/changelog.md).
- **Data quality:** fixed geo, language and device; compare overlap with prior weeks; require two agreeing snapshots before creating a hypothesis; check against Search Console.
- **Untrusted text:** OWASP lists web content as an injection route with no foolproof fix [[S]](https://genai.owasp.org/llmrisk/llm01-prompt-injection/). One vendor pricing page I opened already carried text aimed at AI agents. Strip hidden text, extract with a tool-less model into a strict schema, and require human approval before any scraped claim reaches a creative.
- **Retention:** price, rank and merchant 24 months; raw payloads 30 days; reviews as themes plus short de-identified excerpts; competitor images as URL, hash and embedding.

## 6. Traps and myths

- **"Google lost, so scraping is cleared."** It lost on pleading defects and can refile; Reddit's case continues.
- **"The vendor's legal shield covers us."** SerpApi's excludes DMCA violations and claims outside US courts; SearchAPI's excludes how you use the data [[P]](https://www.searchapi.io/pricing).
- **Look-alike publishers.** `apifry` is not Apify: 5 users, 50% success [[P]](https://apify.com/apifry/trustpilot-reviews-scraper). A search summary called it official. Allow-list exact slugs.
- **"100% success"** means little with 12 users. Another listed Shopping Actor shows 0% [[P]](https://apify.com/solidcode/google-shopping-scraper).
- **"From $X"** is normally the Business-plan price.
- **SP-API's $1,400 annual fee** was cancelled in May 2026 [[S]](https://ppc.land/amazon-drops-sp-api-fees-after-developer-pushback).
- **Depth.** Signed-out desktop users now hit a sign-in wall after page 3 of web results [[S]](https://www.ghacks.net/2026/12/20/google-search-signed-out-limit-three-pages/). Do not design for top 100.
- **Bright Data Fast SERP** endpoints stop on 10 January 2027 [[P]](https://docs.brightdata.com/products/serp-api/fast-serp/shopping-search).

## 7. Could not verify

- DataForSEO support for Ukraine in Google Shopping: its public [locations file](https://cdn.dataforseo.com/v3/locations/locations_merchant_google_2026_11_02.csv) was too large to read. Check with one API call.
- Real result quality for Ukraine from any vendor or Actor; nothing was run. For SearchAPI, also the ads returned per request and whether each page counts as one search.
- How completely the Ads Transparency Center shows Shopping and Performance Max ads; Google's page names Search, Display, Gmail and YouTube only.
- Merchant API price, visibility and best-seller coverage for Ukraine; check in a tenant account.
- Exact last-modified dates of Actors (not in the page text I received).
- Whether the page-3 sign-in wall affects the Shopping tab.
- Etsy's API and site terms (page refused access); I relied on secondary reports.
- How long the public Ad Library keeps ended Ukrainian ads. Assume they disappear, and snapshot weekly.
- Final outcome of X v. Bright Data (I saw only the settlement headline; the article was blocked). Ukrainian personal-data law was not researched.
- Any independent measurement of how price position changes Shopping clicks.

## 8. Sources

All claims link inline. Most important primaries:

- Court filings: [Reddit opinion, 31 July](https://storage.courtlistener.com/recap/gov.uscourts.nysd.651592/gov.uscourts.nysd.651592.104.0.pdf) (scan; I read the holding, customer-liability and conclusion pages, not all 63); [Oxylabs opinion, 2 December](https://storage.courtlistener.com/recap/gov.uscourts.nysd.651592/gov.uscourts.nysd.651592.204.0.pdf); [Google order, 9 November](https://storage.courtlistener.com/recap/gov.uscourts.cand.461513/gov.uscourts.cand.461513.62.0.pdf); [Google withdrawal, 17 December](https://storage.courtlistener.com/recap/gov.uscourts.cand.461513/gov.uscourts.cand.461513.66.0.pdf)
- Apify: [pricing](https://apify.com/pricing), [general terms](https://docs.apify.com/legal/general-terms-and-conditions), [Actor terms](https://docs.apify.com/legal/actor-terms-and-conditions.md), [MCP](https://docs.apify.com/platform/integrations/mcp)
- SERP vendors: [DataForSEO](https://dataforseo.com/pricing/merchant/google-shopping-api), [SearchAPI](https://www.searchapi.io/pricing), [SerpApi](https://serpapi.com/pricing), [Bright Data](https://brightdata.com/pricing/serp)
- Platforms: [Amazon policy](https://sellercentral.amazon.com/mws/static/policy?documentType=AUP&locale=en_US), [Merchant Center popular products](https://support.google.com/merchants/answer/9712881?hl=en), [Meta ads_archive](https://developers.facebook.com/docs/graph-api/reference/ads_archive/)
- Research: [Nozzle SERP study](https://nozzle.io/research/poisoned-google-serps/), [visual distinctiveness](https://arxiv.org/abs/2608.21691), [reviews vs interviews](https://dspace.mit.edu/handle/1721.1/124203)
