# Competitive landscape: AI creative intelligence and ad-creative automation

Checked 2026-12-28. Prices are list prices in USD per month, billed monthly, as seen on that date unless stated. **[P]** = primary page opened. **[S]** = secondary source, or an official page seen only as a search excerpt; many are competitors' blogs, so read them as biased. **[U]** = my inference, or not verified. Pages were read through a summarising fetch tool, so re-check price and policy wording at the link before relying on it.

## 1. Key findings

1. **At least eight vendors sell "the full loop", and I found no controlled lift study from any of them** [U]. Plans that generate, launch and track start at $14 [P](https://trypencil.com/pricing). Sell proof, not the loop.
2. **Evaluation is the bottleneck, not generation.** In three Meta-authored experiments the best AI creative beat the best human one by 36–47% on engagement, yet the offline model's top pick finished 43rd of 50 [P](https://arxiv.org/html/2607.23696). These were emails and push messages, not auction ads. Use pre-launch scores as a filter and let adaptive tests decide.
3. **More creatives mostly means more losers.** Among 49 top game advertisers, creatives that never passed $100 of spend grew more than 6x in a year; those above $10,000 grew 1.7x [P](https://sensortower.com/blog/state-of-game-advertising-2026). The top 2% of gaming video ads take 60.7% of spend [P](https://www.appsflyer.com/blog/measurement-analytics/video-ads-vs-image-ads/). Optimise for cheap kills and learning per dollar.
4. **Basic generation is close to free.** TikTok Symphony costs advertisers nothing [P](https://ads.tiktok.com/help/article/about-symphony-credits), Meta's image-to-video is generally available [P](https://www.facebook.com/business/news/advertising-week-new-york-2026), and about 10 million advertisers used a Meta generative tool in Q3 2026 [S](https://www.exchange4media.com/digital-news/metas-ad-revenue-jumps-26-to-631-billion-as-ai-boosts-conversions-ad-prices-159351.html). Call models through an adapter; build none.
5. **MCP is table stakes and launch can be bought, but direct network access is a risk.** AdManage.ai launches to 15 networks, including AppLovin and Unity, from $249.99 with REST and MCP [P](https://admanage.ai/pricing). AppLovin's own MCP README describes a limited beta with a whitelist-only management key [S](https://www.pkgstats.com/pkg:applovin-mcp). Start with export packages and apply for access in week one.
6. **Competitor ingestion is a buy decision.** Meta's official library API returns non-political ads only if they reached the EU [P](https://developers.facebook.com/docs/graph-api/reference/ads_archive/). TikTok's covers the EU/EEA, UK, Switzerland and Brazil, not Ukraine or the US [P](https://developers.tiktok.com/docs/en/commercial-content-api-supported-countries). Paid feeds cost $0.99–1.88 per 1,000 requests [P](https://scrapecreators.com/), or $12,000 a year for mobile-game creatives [P](https://www.gameanalytics.com/pricing).
7. **Playables have demand but a thin tool market.** Sett raised $30M [S](https://siliconangle.com/2026/03/30/sett-raises-30m-grow-agent-based-ai-platform-game-studios/) and still needs human QA and polish [P](https://claude.com/es/customers/sett). Reforged Labs announced its closure in August; its CEO said "The market is small" [S](https://pocketgamer.biz/reforged-labs-shuts-down-as-ceo-says-ai-is-closing-its-market-opportunity/). Treat playables as a template module plus validator, after the MVP.
8. **Standalone creative analytics is being absorbed.** MagicBrief's site now redirects to Canva Grow [P](https://magicbrief.com/pricing). Superads became Superside Pro because customers wanted next steps, not only insight [P](https://www.superads.ai/blog/superads-is-now-superside-pro). Motion leads with an agent and no longer shows prices [P](https://motionapp.com/pricing). A dashboard is a feature; the product is the next decision.
9. **Policy blocks restricted categories before creative quality matters.** TikTok bans ads for police or military gear and names uniforms and vests; general-use products are exempt [P](https://ads.tiktok.com/resources/help/article/tiktok-ads-policy-dangerous-products-or-services). Meta's US-facing text allows protective vests, holsters and military clothing to adults, but its UK text does not list them [S](https://transparency.meta.com/policies/ad-standards/restricted-goods-services/weapons-ammunitions-explosives). Google's page is silent on body armour and drones [P](https://support.google.com/adspolicy/answer/6014299?hl=en). Rules per platform, country and category belong in the MVP. For the two defence-adjacent pilots, a TikTok connector can wait [U].
10. **Advertisers carry the risk of AI output.** Meta's revised terms, effective 30 October 2026, say so, and advertisers report AI edits they never chose [S](https://www.contentgrip.com/meta-ai-ad-edits-liability/). In a 500-person survey, 89% were comfortable with AI preparing actions for approval and 50% with full autonomy [S](https://ppc.land/only-6-of-marketers-act-on-in-platform-ai-recommendations-stackadapt-finds/). Approval and an audit trail are selling points.
11. **Ukraine and CEE are a beachhead, not the market.** Google's Pomelli excludes Ukraine and is English-only [P](https://support.google.com/labs/answer/16945066). But Canva has a Ukrainian-language Grow page [S](https://www.canva.com/uk_ua/canva-grow/), and Zeely, founded in Ukraine [P](https://zeely.ai/about/), has the US as its main market [S](https://forbes.ua/ru/news/ukrainskiy-startap-zeely-peremig-u-konkursi-deel-i-jp-morgan-ta-zaluchiv-1-mln-investitsiy-26052026-39117).
12. **Billing trust is an easy win.** Arcads scores 2.5/5 with about 51% one-star reviews [P](https://uk.trustpilot.com/review/arcads.ai); AdCreative.ai scores 3.5/5 with 32% [P](https://uk.trustpilot.com/review/adcreative.ai). Charges, cancellations and refunds dominate. Show cost per asset, cap spend, make cancelling easy.

## 2. Comparison tables

### 2.1 Creative analytics and intelligence

| Product | What it automates | API / MCP | Price seen | Weaknesses | Source |
|---|---|---|---|---|---|
| Motion | Reports, AI tagging, ad library, "Runneth" agent | MCP | Sales call; reviews report Starter going from $250 to $999 during 2026 | Tags need manual fixes, slow loading, no Google Ads creative data | [P](https://motionapp.com/pricing) [P](https://help.motionapp.com/en/articles/15891626-runneth-pricing-and-packs) [S](https://madgicx.com/blog/motion-review) |
| Superside Pro (was Superads) | Reports, competitor tracking, concept agents | Not stated | $499 flat, unlimited seats and spend | Human production costs extra | [P](https://www.superads.ai/pricing) |
| Atria | Tagging, strategist agent, ad generation, Meta launch | MCP and REST on every plan | Billed annually: $39, $129, $343, $959 | Meta is the only launch target; 25 launches a month on Core | [P](https://www.tryatria.com/pricing) |
| Foreplay | Swipe file, ad search, competitor tracking, own-ad analytics | API and MCP from Workflow | $59, $249, $459; API: 100,000 ads for $99 | No generation or launch listed; library-size claims conflict | [P](https://www.foreplay.co/pricing) [P](https://www.foreplay.co/api) |
| Segwise | Tags video, static and playable ads across 15+ networks and 5 MMPs; pre-flight score; generates static and video | MCP on every account; cannot launch or change budgets | $999 up to $250K ad spend; $99 under $50K | Playables are made by its team; a rival lists $499 and $1,699 | [P](https://segwise.ai/features/creative-intelligence) [P](https://segwise.ai/features/mcp) [S](https://www.genielabs.tech/compare/ai-playable-ad-tools) |
| Alison.ai | Tagging, briefs, storyboards, video, pre-launch checks | MCP on every plan | Billed annually: $494, $2,486 | Starter tags 1,000 creatives a month; credits expire | [P](https://www.alison.ai/pricing) |
| AppsFlyer Creative Optimization | AI tagging joined to installs, ROAS, retention | MCP in beta, mostly read-only | Paid add-on, price not public | Needs AppsFlyer | [P](https://support.appsflyer.com/hc/en-us/articles/36349070304785) [S](https://segwise.ai/blog/appsflyer-creative-optimization-alternatives) |
| Triple Whale | Store analytics; Creative Mode (10 December) builds ads and batch-launches to Meta | MCP, read-only | Quote; last published from $219 | 12-month contract | [S](https://www.triplewhale.com/blog/moby-updates-dec-2026) [S](https://blog.coupler.io/triple-whale-pricing-overview/) |
| Canva Grow 2.0 | Static and video ads, bulk publish, tagging, refresh suggestions | None found | Creation and publishing on every plan, including Free; tagging needs Business | Meta, TikTok and LinkedIn only; North America, Australia and UK first | [S](https://www.cityam.com/?p=2437794) [S](https://www.digitalapplied.com/blog/canva-grow-2-agentic-paid-media) |
| Madgicx | Meta optimisation and automation | MCP | $45 to $329, up to $30K spend | Google is read-only | [P](https://madgicx.com/pricing) [S](https://segwise.ai/blog/best-ai-agents-ad-creative-performance-marketing-2027.md) |
| VidMob, CreativeX | Enterprise creative scoring and brand rules | VidMob: MCP and REST | Quote | No 2026 news found for CreativeX | [S](https://help.vidmob.com/en/articles/15555021-what-does-the-vidmob-mcp-do) [S](https://www.businesswire.com/news/home/20260610086583/en/) |
| Hawky | Reports, chat, agents acting on bids, budgets and creative | None stated | Quote | No published results found | [S](https://hawky.ai/pricing?wmc-currency=USD) |
| AdManage.ai | Bulk launch to 15 networks | REST and MCP on every plan | $249.99, $599.99, $1,199.99 | A launcher, not an analyst | [P](https://admanage.ai/pricing) |

**How tagging works.** Vendors auto-tag hook type, claim, visual, CTA and product, then join tags to spend and ROAS. Segwise also lets users test and approve custom tag definitions [P](https://segwise.ai/features/mcp). AppsFlyer reports on 140 elements [P](https://www.appsflyer.com/blog/measurement-analytics/video-ads-vs-image-ads/). I found no vendor that publishes tag accuracy [U], so keep a versioned taxonomy and a hand-labelled test set.

### 2.2 Ad libraries and spy tools

| Product | Coverage | API / MCP | Price seen | Weaknesses | Source |
|---|---|---|---|---|---|
| Sensor Tower / Pathmatics (bought AppMagic in May 2026) | Cross-channel ads and apps | API add-on, reported $5–20K a year | Quote; median contract $74,415 a year | Price | [S](https://www.vendr.com/marketplace/sensor-tower) [S](https://creatify.ai/es/blog/sensor-tower-pricing-(2026)-plans-credits-and-what-you-ll-actually-pay) [S](https://appmagic.rocks/blog/appmagic-acquired-by-sensor-tower) |
| GameAnalytics Ad Insights | 3B+ creatives, 100+ networks, playables | API sold separately | $499, or $299 billed annually; creative API $12,000 a year, or $499 plus $20 per 100 calls | Its MCP covers your own game data only | [P](https://www.gameanalytics.com/marketiq/ad-insights) [P](https://www.gameanalytics.com/pricing) |
| AdMapix | Images, video; playables from Pro | Not stated | $19.90, $49.90, $89.90 | Coverage not stated | [P](https://www.admapix.com/pricing) |
| BigSpy | Facebook, Instagram, playables; Google, TikTok, Pangle from Growth; Unity on Ultimate | MCP credits | $69, $159, $399, $499 | AppLovin e-commerce ads only | [P](https://bigspy.com/pricing) |
| GetHookd | 22M+ live Meta ads; ad cloning | API and MCP on annual plans, or monthly from Team | $29, $49, $79, $129 | Meta only | [P](https://www.gethookd.ai/pricing) |
| Minea | Facebook, for dropshippers | None mentioned | $49, $99, $199 | TikTok and Pinterest not live yet | [P](https://www.minea.com/pricing) |
| PiPiAds | TikTok | Unconfirmed | $49, $99, $900 reported | Price lists conflict | [S](https://affninja.com/pipiads-pricing/) |
| ScrapeCreators | Meta, TikTok, Google, LinkedIn libraries | API and MCP | $47 for 25,000 requests; $497 for 500,000 | Scraping, so terms-of-service risk [U] | [P](https://scrapecreators.com/) |

### 2.3 Image and video generation

| Product | What it automates | API / MCP | Price seen | Weaknesses | Source |
|---|---|---|---|---|---|
| Creatify, with its Max agent (18 November) | Research, creation, launch and monitoring on Meta, Google, TikTok, Snap, Reddit, LinkedIn | MCP on every plan; API $99 for 500 credits | $10, $27, $47, $136 (sale) | AppLovin is analysis-only; publishes time savings, not lift | [P](https://creatify.ai/pricing) [P](https://creatify.ai/blog/meet-creatify-max-ai-marketing-agent) |
| Pencil | Generates, scores, launches and tracks on Meta, TikTok, YouTube, LinkedIn, DV360 | Not mentioned | $14, $55, custom | No lift evidence found | [P](https://trypencil.com/pricing) |
| Superscale | Ads, competitor research, analytics | MCP | Free; €49 to €399 plus VAT | Base pack covers about two videos | [P](https://superscale.ai/pricing) |
| Zeely | Small-business ads and Meta launch; budget automation on Scale | MCP | $59, $375, $995 | Meta only; a rival cites a 12% fee on ad spend | [P](https://zeely.ai/pricing/) [S](https://creatify.ai/id/blog/zeely-pricing-(2026)-plans-credits-and-what-you-ll-actually-pay) |
| Arcads | AI-actor videos | API listed | Hidden; about $110 for 8,000 credits | Poor reviews (finding 12) | [S](https://creatify.ai/blog/arcads-pricing-(2026)-plans-credits-and-what-you-ll-actually-pay) |
| AdCreative.ai | Static ads, scoring, compliance checker | Enterprise API [S](https://segwise.ai/blog/best-ai-agents-ad-creative-performance-marketing-2027.md) | $39, $249, $999 | No accuracy data for the checker | [P](https://www.adcreative.ai/compliance-checker) |
| HeyGen | Avatars, translation into 175+ languages | MCP and API | $29, $49, $149 | Not an ad workflow | [P](https://www.heygen.com/pricing) |
| ElevenLabs Ads Engine | Pulls live ads, dubs, resizes, pushes them back to Meta and Google | API for select customers | Pro plan and above | Ukrainian not named | [P](https://elevenlabs.io/ads-engine) |
| Poolday | Video-ad pipelines; clients include game publishers [S](https://naavik.substack.com/p/the-state-of-ai-for-mobile-ad-creatives) | API and MCP | $1,250, $5,000, $15,000+ | Price; playables not mentioned | [P](https://www.poolday.ai/pricing) |
| MakeUGC | UGC-style video | API and MCP from Growth | $59, $79, $149 | $2.48–3.93 per 10-second video | [P](https://www.makeugc.ai/pricing) |
| Omneky | Multi-format ads | MCP listed, plan unclear | $29, $99, $249 | Plan features not stated | [P](https://www.omneky.com/pricing) |
| Higgsfield | General video suite | MCP | $19, $59, $129+ | Price page names no ad features | [P](https://higgsfield.ai/pricing.md) |
| Smartly | Enterprise creative, media and incrementality | MCP announced | Quote; median contract $90,000 a year | Enterprise only | [S](https://vendr.com/marketplace/smartly-io) [S](https://www.smartly.io/press/smartly-synapse) |
| Icon | Began as an AI ad maker; now sells human-made UGC | – | $1,000 for six ads | AI product reported shut in March 2026 | [P](https://icon.com/pricing) [S](https://techstartups.com/2026/03/05/icon-the-ai-ad-startup-shuts-down-after-spending-12m-on-the-icon-com-domain/) |

### 2.4 Playables

Human-made playables cost about $2,000–10,000 each, and AppLovin says its in-house studio is free to its advertisers [S](https://admiral.media/playable-ads/cost/).

| Product | What it automates | API / MCP | Price seen | Weaknesses | Source |
|---|---|---|---|---|---|
| Sett | Agents build video and playable concepts | Not published | Demo only | Headline spend figure comes from one unnamed studio | [P](https://claude.com/es/customers/sett) [S](https://www.genielabs.tech/compare/ai-playable-ad-tools) |
| Layer | Prompt, screenshots or gameplay to network-ready HTML5 | Not stated | Included in standard plans, no export fee | Source is a sponsored article | [S](https://www.pocketgamer.biz/layer-launches-ai-playable-ad-generator-to-tackle-production-bottlenecks-for-mobile-game-studios/) |
| Playable Ads Maker | Templates, AI builder, 12 networks | API and webhooks from Studio | $19.99, $99.99, $349.99; $10 per export | Studio credits cover about two AI games | [P](https://playableadsmaker.com/pricing) |
| Make It Playable | Site or prompt to playable; results import, fatigue alerts | None mentioned | €49, €249, €699 | Founding prices; list is double | [P](https://makeitplayable.com/pricing) |
| Code Maestro | Chat to playable, six networks | None seen | $49, $149, $299 | No performance data seen | [P](https://www.code-maestro.com/pricing) |
| Genie Playable | Brief to playable, eight networks | None stated | $490; $249 for startups | Publishes no performance numbers | [P](https://www.genielabs.tech/compare/ai-playable-ad-tools) |
| PlayableMaker | Builder, AI assets, 15 networks | – | €159, €599, €1,299 | No-code builder starts at €599 | [S](https://playableadsmaker.com/vs/playablemaker) |
| Unity Playworks (was Luna) | Unity plugin, variants, testing | – | None on page; reported free for Unity Ads, Pro $15,000 | Other networks need Pro | [P](https://unity.com/products/playworks) [S](https://www.genielabs.tech/compare/ai-playable-ad-tools) |
| Playturbo, Playable Factory, Craftsman+ | Templates, managed studio | – | Not published | Sold through demos | [S](https://www.genielabs.tech/compare/ai-playable-ad-tools) |

### 2.5 Platform-native tools

| Platform | Shipped by December 2026 | Cost and access | What it commoditises | Source |
|---|---|---|---|---|
| Meta | Image-to-video; Ads Creative Studio (what works and why, hook and caption edits) rolling out; Ads MCP and CLI in open beta. The assistant that runs campaigns was still in testing in October | MCP open in all regions; actions need approval | Variants, resizing, Meta-only insight, chat reports | [P](https://www.facebook.com/business/news/advertising-week-new-york-2026) [P](https://www.facebook.com/business/news/meta-ads-ai-connectors) |
| Google | Asset Studio: brief-to-assets, one-click A/B tests; dubbing into 33 languages for select accounts; Pomelli | Asset Studio launched in English; Pomelli is free | Product statics, simple video, dubbing | [P](https://blog.google/products/ads-commerce/asset-studio-updates) [S](https://searchengineland.com/google-ads-rolls-out-ai-video-dubbing-in-asset-studio-489693) |
| TikTok | Symphony images, avatars, dubbing, video; Ads MCP and a skills marketplace | Free; weekly credits cover generated video | Avatars, translation | [P](https://ads.tiktok.com/help/article/about-symphony-credits) [P](https://ads.tiktok.com/business/en/blog/tiktok-agentic-hub-ai-agents-skills-mcp) |
| AppLovin | AI interactive pages for web advertisers; URL-to-video in early access. Playables for games are planned, without a date | Video free in early access | E-commerce end cards now, playables later | [P](https://applovin.com/en/blog/automating-creative) [P](https://applovin.com/en/blog/generating-video) |
| Amazon | Creative Agent for display, video and audio | Free; US only at launch in November 2025 | Marketplace ads | [P](https://advertising.amazon.com/resources/whats-new/unboxed-2025-creative-agent) |

No native prompt-to-playable generator was found on any major network on 19 November 2026 [S](https://admiral.media/playable-ads/ai/).

### 2.6 Does the loop work? Evidence on lift

- **Who claims it:** Creatify Max, Canva Grow, Triple Whale, Zeely, Pencil, Atria, Superscale, Hawky, and Sett for games. On paper Creatify Max is the most complete: six ad channels, approval cards and scheduled monitoring.
- **What they publish:** Creatify reports only time savings [P](https://creatify.ai/blog/meet-creatify-max-ai-marketing-agent). Canva has published no CTR or ROAS lift [S](https://www.digitalapplied.com/blog/canva-grow-2-agentic-paid-media). Meta's 5% conversion gain comes without a method [P](https://www.facebook.com/business/news/advertising-week-new-york-2026).
- **Field study (Columbia, TUM, Harvard, 2025 working paper):** AI images got 0.76% CTR against 0.65% for human ones, but the difference was not significant between ads of the same campaign and day. AI images that did not look AI-made reached 0.79%, AI-looking ones 0.62%. Purchase campaigns showed no significant conversion effect [P](https://www.columbia.edu/~on2110/Papers/AI_in_disguise.pdf).
- **NYU Stern experiments:** fully AI-made ads got up to 19% higher CTR; AI edits of human ads added nothing; disclosing AI cut CTR by 31.5% [P](https://www.stern.nyu.edu/experience-stern/faculty-research/ai-advertising-paradox).
- **Platform A/B tests** can pick a winner inside one campaign, but each ad reaches a different audience mix, so they do not prove which creative element caused it [P](https://www.ama.org/2025/01/07/can-you-trust-your-ad-data-a-new-study-exposes-a-hidden-flaw-in-a-b-testing-on-digital-ad-platforms/).

### 2.7 Market signals, 2025–2026

- **Closures and pivots:** Icon, MagicBrief, Reforged Labs, Superads (sources above).
- **Acquisitions:** Appier–AdCreative.ai, $38.7M, agreed February 2025 [S](https://www.appier.com/en/press-media/appier-acquires-adcreative.ai-in-strategic-move); Publicis–AdgeAI, March 2026 [S](https://www.marketingdive.com/news/publicis-acquires-adgeai-to-sift-quality-creative-from-content-glut/814675/); Smartly–INCRMNTAL, announced March [S](https://www.smartly.io/press/smartly-to-acquire-incrmntal); Samba–Bestever, June [S](https://thedesk.net/2026/06/samba-acquires-bestever-ai/); Brunner–AdSkate, July [S](https://ppc.land/brunner-buys-adskate-as-independent-agency-bets-on-ai-creative-testing/).
- **Funding:** Arcads $16M [S](https://www.arcads.ai/blog/arcads-raises-16m-seed); Kohort $7M for user-acquisition agents [S](https://www.pocketgamer.biz/exclusive-kohort-raises-7m-to-build-ua-ai-agents-for-mobile/); Higgsfield $400M at $5.4B [S](https://thenextweb.com/news/higgsfield-series-b-400m-5-4bn-valuation-700m-revenue).
- **Reading:** money goes to generation at scale and gaming agents, while small analytics tools are bought by agencies and suites [U].

### 2.8 Under-served segments

| Segment | Evidence of a gap | Evidence against | Verdict [U] |
|---|---|---|---|
| Small e-commerce, Ukraine and CEE | Pomelli unavailable [P](https://support.google.com/labs/answer/16945066); Canva Grow launched elsewhere first; digital ads grew 22% to UAH 54.8B in 2025, by IAB Ukraine's count [S](https://ppc.land/ukraines-digital-ad-market-eyes-18-growth-in-2026-led-by-video-and-ctv/) | Real growth of the wider ad market is put at 1.8% for 2026 [S](https://thepage.ua/ua/news/siny-na-reklamu-2027-mediainfliatsiia-forward-havas); I found no budget data for small shops | Real, but low-paying |
| Ukrainian-language creative | TikTok's dubbing help [P](https://ads.tiktok.com/resources/help/article/how-to-translate-and-dub-videos-with-symphony-creative-studio?lang=en) and ElevenLabs' page do not name Ukrainian | HeyGen claims 175+ languages; Google dubs into 33 but publishes no list | A feature |
| Restricted categories | Rules differ by platform and region (finding 9); no checker publishes accuracy | A checker costs from $1 a run [S](https://apify.com/astilled/ad-guard-ai-global-compliance-audit-engine); the platform decides | Good entry point, small market |
| Mobile user-acquisition studios | Teams hire engineers to build this in-house, as the reference job post shows [P](https://djinni.co/jobs/851477-ai-engineer-vibe-coder/) | Reforged Labs closed; Segwise charges $99 under $50K spend | Needs a design partner first |
| Agencies | Agency tiers sell at €699 (Make It Playable) and $1,199.99 (AdManage.ai) | Superside Pro includes unlimited ad accounts for $499 | A channel, not a wedge |
| Self-hosted, private data | I found only early open-source parts, such as a creative studio [P](https://github.com/thenish444/ai-ad-creative-studio) and an analytics hub [P](https://github.com/thenish444/ads-analytics-hub), both MIT with 0 stars | No evidence of willingness to pay found | Portfolio and services |
| Hypotheses with honest statistics | No product page I read shows sample size, uncertainty or a holdout beside a "winning" element | AppsFlyer exposes incrementality data through MCP [P](https://support.appsflyer.com/hc/en-us/articles/36349070304785) | Strongest gap |

### 2.9 The reference case, step by step

| Step | Can be bought today | Still missing |
|---|---|---|
| Competitor creatives | ScrapeCreators; GameAnalytics API for games | Provenance and usage rights |
| Ideas and scripts | Segwise, Alison.ai, any LLM | Link to what was already tested |
| Video and geo variants | Creatify API, HeyGen, ElevenLabs | Ukrainian quality checks |
| Playables | Playable Ads Maker API, Make It Playable | Check that gameplay matches the app |
| Policy and spec checks | AdCreative.ai's checker | Published accuracy, per-network specs |
| Launch | AdManage.ai | – |
| Learning | Segwise, AppsFlyer | Uncertainty and hypothesis history |

For a team spending under $50K a month, a stitched stack costs about **$600 in the first month**: ScrapeCreators $47, Creatify API $99, Playable Ads Maker $99.99, AdManage.ai $249.99, Segwise $99 [U]. In-app competitor creatives add $499 or more. That is the price a new product has to beat.

## 3. Positioning recommendation

**Build the decision layer, not another generator** [U]: software that says what to test next, checks every asset before launch, and records what each test proved. Buy or plug in the rest.

**Wedge A: pre-flight gate (start here).** Checks each asset against platform, country, category, brand and technical rules, then routes it to a person and logs the decision.
- For: needs no write access; pilots can supply real rejections; advertisers carry the AI risk (finding 10); no rival publishes accuracy.
- Against: easily copied as a feature (AdCreative.ai has a checker, Segwise a pre-flight score); approval can never be promised; restricted niches are small.
- Prove first: precision and recall on the pilots' past approvals and rejections, compared with a plain LLM prompt.

**Wedge B: evidence ledger (the core product).** Hypothesis, variants, planned test, verdict with uncertainty, and a memory that agents must cite.
- For: targets the measured bottleneck (finding 2); works with any generator; vendors who sell volume have little reason to publish failure rates; strong portfolio value.
- Against: Segwise and AppsFlyer already join tags to outcomes; each test needs enough spend, and growth in creative output mostly stalled below $1M of quarterly spend [P](https://www.appsflyer.com/blog/measurement-analytics/video-ads-vs-image-ads/); the pilots appear to sell products, not apps.
- Price anchors: Segwise $99 for small spenders, Atria $129, AdManage.ai $249.99. An entry price of $99–249 looks plausible [U].
- Prove first: five interviews with user-acquisition teams and one design partner before building AppLovin or Unity connectors.

**Wedge C: open-core pipeline kit plus integration services.** Self-hosted, for teams that build in-house, with first-class Ukrainian support.
- For: matches the reference job post; earns service revenue; best public portfolio.
- Against: services do not scale; local budgets are thin; support falls on one engineer.

**Order:** ship A on Meta using the pilots' read-only history, with B's data model underneath from day one. Choose C if B finds no design partner, or if getting hired matters more than SaaS revenue.

**Not worth building**

| Skip | Because | Do instead |
|---|---|---|
| Own ad library or scraper | Feeds from $0.99 per 1,000 requests; GetHookd from $29 | Adapter that stores source and rights |
| Avatars, base image or video models | Symphony is free; Creatify starts at $10 | Provider adapter and cost ledger |
| URL-to-static ads | Pomelli and Canva's free plan | Import their output |
| Meta-only dashboard or ads chat | Meta's own MCP and Ads Creative Studio | Cross-network view with uncertainty |
| Multi-network launcher | AdManage.ai from $249.99 | Export pack, integrate later |
| Playable engine | Builders from $19.99; AppLovin is working on its own | Templates and a validator |
| "Winning ad" score | The model's top pick finished 43rd of 50 | Risk filter plus adaptive test |
| Bid and budget autopilot | Birch rules from $99 [S](https://segwise.ai/blog/best-ai-agents-ad-creative-performance-marketing-2027.md); Madgicx from $45 | Read-only recommendations |

## 4. Traps and myths

- **"Meta fully automates ads by the end of 2026."** The date comes from a June 2025 press report. One review of Meta's posts and earnings calls found no such commitment [S](https://mockingbird.digital/blog/meta-fully-automated-ads-2026).
- **"AI ads beat human ads."** On average they tie (section 2.6). Gains come from testing many and keeping the best (finding 2).
- **"Winning tags cause wins."** Strong social proof took up to 69% of puzzle and lifestyle video spend but 3.2% of image spend on one network [P](https://www.appsflyer.com/blog/measurement-analytics/video-ads-vs-image-ads/). A tag is a hypothesis.
- **"Free means available."** Check country, language and account eligibility before designing around a platform tool.
- **"List price is the cost."** Credits expire (Alison.ai, TikTok), launches are capped (Atria), and price follows ad spend (Segwise, Madgicx).
- **"An AI playable only has to work."** The UK regulator banned four mobile-game ads on 4 November 2026 for showing gameplay not in the game [S](https://mobilegamer.biz/asa-bans-misleading-mobile-game-ads-from-king-scopely-dark-war-survival-publisher-and-more/). QA must compare the ad with the product.
- **"One shared developer app is fine."** Vendor blogs report that restrictions on a shared Meta app hit every account behind it [S](https://portermetrics.com/en/tutorial/meta-ads-mcp-ban/). Isolate tenants and throttle bulk edits.
- **"One vendor is enough."** Icon, MagicBrief and Reforged Labs all closed or changed business in 2026. Keep assets, prompts and results exportable.

## 5. Could not verify

- **Prices:** current paid plans for Motion, Triple Whale, VidMob, CreativeX, Sensor Tower, AppMagic, PiPiAds, SocialPeta, Playturbo, Playable Factory, Craftsman+, and AppsFlyer's add-on. Segwise's pricing page blocked access; its $999 comes from feature pages.
- **Access:** AppLovin's API page does not mention a whitelist [P](https://support.applovin.com/en/growth/promoting-your-apps/api/axon-campaign-management-api), while its MCP README does. Ask an account manager.
- **Policy:** Meta's full weapons text would not load, and I found nothing specific to Ukraine. Check in the live ad accounts.
- **Availability in Ukraine or Ukrainian:** Symphony, Google dubbing, Advantage+ generation, Canva Grow.
- **Status:** Replai (no 2026 news found); general release of AppLovin's video generator.
- **Claims:** any vendor's churn; Poolday's reported $11M round; Zeely's revenue; performance of AI-built against human-built playables at scale.

## 6. Sources

Claims link to their sources above. These carry the most weight:

- **Evidence on creative performance:** [Meta and University of Michigan paper](https://arxiv.org/abs/2607.23696), [Columbia, TUM and Harvard paper](https://www.columbia.edu/~on2110/Papers/AI_in_disguise.pdf), [AMA on A/B tests](https://www.ama.org/2025/01/07/can-you-trust-your-ad-data-a-new-study-exposes-a-hidden-flaw-in-a-b-testing-on-digital-ad-platforms/), [AppsFlyer](https://www.appsflyer.com/blog/measurement-analytics/video-ads-vs-image-ads/), [Sensor Tower](https://sensortower.com/blog/state-of-game-advertising-2026)
- **Platforms:** [Meta, October 2026](https://www.facebook.com/business/news/advertising-week-new-york-2026), [Meta Ads MCP](https://www.facebook.com/business/news/meta-ads-ai-connectors), [Google Asset Studio](https://blog.google/products/ads-commerce/asset-studio-updates), [TikTok Symphony credits](https://ads.tiktok.com/help/article/about-symphony-credits), [AppLovin creative automation](https://applovin.com/en/blog/automating-creative)
- **Closest rivals:** [Segwise](https://segwise.ai/features/creative-intelligence), [Creatify Max](https://creatify.ai/blog/meet-creatify-max-ai-marketing-agent), [Alison.ai](https://www.alison.ai/pricing), [Atria](https://www.tryatria.com/pricing), [AdManage.ai](https://admanage.ai/pricing)
- **Market view:** [Naavik on AI for mobile ad creatives](https://naavik.substack.com/p/the-state-of-ai-for-mobile-ad-creatives), [Reforged Labs closure](https://pocketgamer.biz/reforged-labs-shuts-down-as-ceo-says-ai-is-closing-its-market-opportunity/)
