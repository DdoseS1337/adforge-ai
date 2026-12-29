# 11. Performance science: prediction, experiments and causality for ad creatives

As of 2026-12-28.

**Tags.** **[P]**: I opened the primary page or paper (for some papers only the abstract). **[S]**: secondary source, search excerpt or vendor data. **[U]**: my inference or my own calculation. Tags link to the source. Calculations were run as scripts; the sample-size formula was checked by simulation.

**Terms.** *Event*: one click or one order. *Shrinkage*: pulling a noisy result towards the average of similar creatives, harder when it has few events. *Winner's curse*: the top of a noisy list is overestimated. *Out-of-time test*: train on older creatives, test on newer ones. *Spread*: how much creatives truly differ (standard deviation of the log rate). I plan with 0.3, which is an assumption [U].

## 1. Key findings

1. **No pre-launch "performance score" in the MVP.** Asked which of two ads gets the higher click-through rate (CTR), general models are at coin-flip level: GPT 47.6–49.9%, Gemini 48.2–49.4% [[P]](https://arxiv.org/html/2610.13066). Models trained for the task on 37,020 to 1.15M pairs reach about 59% [[P]](https://arxiv.org/html/2610.13066) [[P]](https://arxiv.org/html/2502.06823). Such a ranking carries about as much information as one or two observed clicks per creative [U]. → Vision models tag, describe and check compliance. They do not judge.
2. **With ~60 ad labels and ~5 above 30 orders, raw CPA and ROAS rankings are mostly noise.** In a simulated account of this shape (60 creatives, typically 4 orders each) the raw "winner" looked 4.4× better than average and was truly 1.3×. The pick after shrinkage was estimated at 1.6× and was truly 1.7× [U]. On 167 replicated Meta experiments, shrinkage cut estimation error by about 21% [[P]](https://arxiv.org/abs/2603.12867). → Shrinkage with intervals is the MVP model.
3. **Order-level tests of single creatives are mostly unaffordable.** Detecting +20% takes about 430 orders per variant, or 1.44M impressions ($14k at a $10 CPM, 1.5% CTR and 2% conversion) [U]. → Test on hook and CTR; compare orders only between concept families.
4. **Upper-funnel metrics diagnose; they do not stand in for sales.** In one 5,622-ad set, hook rate correlates +0.33 with CTR but −0.32 with conversion per click [[S]](https://www.uplifted.ai/resources/guides/meta-ads-benchmarks). In 432 display experiments, +10% visitors meant only +5–7% converters [[P]](https://marketing.wharton.upenn.edu/wp-content/uploads/2017/08/Johnson-Garrett-PAPER-VERSION-2.pdf). → Never reward the generator on hook or CTR alone.
5. **A platform A/B test measures "ad × delivery algorithm", not the creative.** In 181,890 Meta A/B tests, 22% of audience-balance checks exceeded the usual limit (standardised difference 0.2), against 0.16% in lift tests [[P]](https://arxiv.org/html/2508.21251v1). Such a test can pick the better ad for that platform; it cannot prove why it won [[P]](https://ama.org/2025/01/07/can-you-trust-your-ad-data-a-new-study-exposes-a-hidden-flaw-in-a-b-testing-on-digital-ad-platforms). → Store evidence type and delivery mix with every result.
6. **Test on Google first for this tenant.** Most of its paid sales come from Shopping and Performance Max, so "creative" must include product image, title, feed attributes and asset groups. Google offers asset A/B tests (beta, 4–6 weeks minimum) [[P]](https://support.google.com/google-ads/answer/16807329) and feed-only versus feed-plus-assets tests [[P]](https://support.google.com/google-ads/answer/16030588?hl=en). → Make the `creative` entity platform-neutral.
7. **Inside an ad set the platform already is the bandit.** It moves impressions by its own predictions, so a second bandit there would learn from biased data [U]. External ones have run at bid and budget level [[P]](https://arxiv.org/abs/2003.01452). → Our allocator works weekly, on concepts and budgets.
8. **A ranker should filter a slate, never name the winner.** In a 50-message Meta email test (not ads), the offline model's top pick finished 43rd. Its top 10 held none of the six messages that beat the best human one; its top 30 held five [[P]](https://arxiv.org/html/2607.23696).
9. **Pool similar tenants, not all tenants.** On ten brands (~35 ads each) a ranker scored 62.0 when its criteria came from the brand's own ads, 59.9 when they drew on all brands and 66.5 on similar brands only [[P]](https://aclanthology.org/2026.acl-industry.28/). → Tenant similarity and data-sharing consent belong in the data model now.
10. **Learn per concept, not per file.** Meta groups look-alike ads as variations of one creative and shares learning between them [[P]](https://www.facebook.com/business/news/demystifying-creative-diversification). → Deduplicate by embedding; aggregate by `concept_id`.
11. **Learning "which features work" needs many creatives, not many impressions.** A +30% tag effect takes about 21 creatives with the tag and 21 without; +20% takes 43 and 43 [U]. → Use 5–8 readable tags, not 200.
12. **Generative AI gives cheap volume, not proven sales.** AI images reach CTR parity after controls, with no significant conversion effect [[P]](https://www.columbia.edu/~on2110/Papers/AI_in_disguise.pdf). Human–AI teams produce about 50% more ads per person, but more alike [[P]](https://arxiv.org/abs/2503.18238). → Track diversity and keep a control stream.

## 2. How much data is needed

`n per variant = [1.96·√(2·p̄·(1−p̄)) + 0.84·√(p₁·(1−p₁) + p₂·(1−p₂))]² / (p₂ − p₁)²`

Here p₁ is the base rate, p₂ = p₁ × (1 + lift), and p̄ is their mean. This gives 95% confidence (two-sided) and 80% power. It assumes a clean random split and independent impressions. Repeated views by one person break the second assumption, so treat these numbers as minimums.

### 2.1 Units per variant [U]

| Metric (unit) | +10% | +20% | +30% | +50% |
|---|---|---|---|---|
| Hook rate 30% (impressions) | 3,762 | 963 | 437 | 162 |
| ThruPlay rate 8% (impressions) | 18,871 | 4,920 | 2,275 | 882 |
| CTR 1% (impressions), or conversion rate 1% (clicks) | 163,095 | 42,693 | 19,826 | 7,750 |
| CTR 1.5% (impressions) | 108,152 | 28,303 | 13,140 | 5,133 |
| CTR 2% (impressions), or conversion rate 2% (clicks) | 80,681 | 21,108 | 9,797 | 3,825 |
| Conversion rate 3% (clicks) | 53,210 | 13,914 | 6,454 | 2,517 |
| Orders per impression 0.03% (CTR 1.5% × conversion 2%) | 5,492,484 | 1,438,485 | 668,376 | 261,530 |

**Rule of thumb for rare outcomes:** the control arm needs about 1,600 events for +10%, 430 for +20%, 200 for +30% and 78 for +50%, whatever the base rate. Multiply n by 1.33 for 3 comparisons, 1.49 for 5 and 1.70 for 10.

### 2.2 Smallest lift a budget can see [U]

Spend assumes a $10 CPM; scale it to the account's own.

| Impressions per variant (spend) | Hook 30% | ThruPlay 8% | CTR 1.5% | Orders 0.03% |
|---|---|---|---|---|
| 3,000 ($30) | +11% | +26% | +68% | not measurable |
| 10,000 ($100) | +6% | +14% | +35% | +394% |
| 30,000 ($300) | +4% | +8% | +19% | +183% |
| 100,000 ($1,000) | +2% | +4% | +10% | +87% |
| 300,000 ($3,000) | +1% | +2% | +6% | +46% |

### 2.3 What a few orders can say [U]

| Orders per creative | 95% interval around the measured rate | Smallest visible lift between two such creatives | Weight of own data after shrinkage (spread 0.3) |
|---|---|---|---|
| 5 | 0.32–2.33× | +305% | 31% |
| 10 | 0.48–1.84× | +181% | 47% |
| 30 | 0.67–1.43× | +88% | 73% |
| 100 | 0.81–1.22× | +44% | 90% |

Shrunk rate = w × own rate + (1 − w) × family average, where w = s² / (s² + 1/orders) and s is the spread. Estimate s from the account as soon as possible.

### 2.4 Definitions and sanity ranges

- **Hook rate** = 3-second plays ÷ impressions [[S]](https://datadrew.io/blog/hook-rate-thumbstop-ratio/). Average 25.4% over 88,329 sales video ads in H1 2026 [[S]](https://billo.app/creative-insider/data-insights/hook-rate-benchmarks-h1-2026/); median 30.8% (middle half 27.8–39.9%) in another vendor's 5,622 ads [[S]](https://www.uplifted.ai/resources/guides/meta-ads-benchmarks).
- **Hold rate** has no official Meta definition that I could find. Vendors divide ThruPlays (15 seconds, or nearly all of a shorter video) by impressions or by 3-second plays [[S]](https://datadrew.io/blog/hook-rate-thumbstop-ratio/). Store raw counts and version the formula.
- **CTR:** median 1.6% outbound [[S]](https://www.uplifted.ai/resources/guides/meta-ads-benchmarks), average 1.93% [[S]](https://billo.app/blog/h1-2026-video-ad-benchmarks/).
- **TikTok** reports 2- and 6-second views, and an early like or click also counts as a 6-second view [[P]](https://ads.tiktok.com/help/article/video-play). Hook rates do not compare across platforms.
- These are vendors' own customers. Use the ranges to catch broken data, not as targets.

## 3. Methods

### 3.1 Method → minimal data → honest answer → tier

Where no source is linked, the minimum is my estimate [U].

| Method | Minimal data | What it honestly answers | Tier |
|---|---|---|---|
| Rates with intervals, spend, delivery mix | Any | What happened, and how sure we are | MVP |
| Empirical-Bayes shrinkage (Beta-Binomial for rates, Gamma-Poisson for orders) | ~20 creatives in a family | Which creatives are probably above average; also softens the multiple-comparisons problem [[P]](https://arxiv.org/abs/0907.2478) | MVP |
| Platform A/B test on hook or CTR | §2.1; at least 7 days on TikTok [[P]](https://ads.tiktok.com/help/article?aid=9875) | Which ad to run here, not why | MVP |
| Google asset and feed experiments | 4–6 weeks, one asset group | Whether these assets help this campaign | MVP |
| Fatigue rule plus Meta webhook | ~10k impressions per window for a 30% CTR drop, ~23k for 20% (from 1.5%) | Whether this ad is decaying now | MVP |
| Mixed model on 5–8 tags | ≥60 concepts, ≥20 per tag value | Which tags go together with better results | Advanced |
| Conversion lift (random holdout) | Google: ≥$5,000 and ≥1,000 conversions for a directional answer [[P]](https://support.google.com/google-ads/answer/16627074). Meta: through a representative [[P]](https://developers.facebook.com/docs/marketing-api/guides/lift-studies), ~$5k and ~500 conversions [[S]](https://kb.triplewhale.com/en/articles/10605805-meta-conversion-lift-experiment) | Whether ads caused extra sales | Advanced |
| Thompson sampling over concepts or budgets | ≥50 conversions a week per arm, or a validated proxy | Where next week's money goes; not a final ranking | Advanced |
| Ridge or small network on tags + embeddings | ~300 concepts with ≥100 clicks | Which drafts to drop | Advanced |
| CatBoost / XGBoost | 300–500+ concepts, and beats ridge out-of-time | Same, with interactions | Research Lab first |
| Conformal intervals | ≥30 calibration creatives, better 100 | How wrong the predictor usually is | With any predictor |
| Fine-tuned multimodal ranker | ≥10k same-campaign pairs | ~59% pairwise accuracy | Research Lab |
| Survival model of fatigue | Thousands of creatives with stop reasons | Time to decay | Research Lab |
| Off-policy evaluation, contextual bandits, RL | Logged probability of every action | What another policy would have earned, on our own surfaces only | Research Lab |
| Bayesian optimisation over prompts | A cheap, valid proxy | What to generate next; the ad paper I read tested it only on simulated personas [[P]](https://arxiv.org/abs/2511.12063) | Research Lab |

**Why not boosting first.** In a medical simulation study, logistic regression stabilised at 20–50 events per variable, while random forests and neural networks were still unstable above 200 [[S]](https://link.springer.com/article/10.1186/1471-2288-14-137). When you try CatBoost, set `boosting_type=Ordered`: it usually does better on small data, but the CPU default is Plain [[P]](https://catboost.ai/docs/en/references/training-parameters/common). TabPFN-2.5 is a good offline baseline, but its weights are non-commercial [[P]](https://huggingface.co/Prior-Labs/tabpfn_2_5).

**SHAP explains the model, not the market.** Its own documentation shows features with zero causal effect looking influential [[P]](https://shap.readthedocs.io/en/latest/example_notebooks/overviews/Be%20careful%20when%20interpreting%20predictive%20models%20in%20search%20of%20causal%20insights.html).

**Tagging errors break intervals.** With labels that are 90% accurate, a nominal 95% interval covered the truth only about 40% of the time in one simulation. A random human-labelled sample corrects this [[P]](https://arxiv.org/html/2306.04746). Plan for ~100 human-checked creatives [U].

### 3.2 What pre-launch prediction achieves in published work

| Data | Result |
|---|---|
| 37,020 ad-image pairs | 58.5–59.6% pairwise; +6.9% CTR online against the originals, no significance test [[P]](https://arxiv.org/html/2610.13066) |
| 17,681 headline tests | Finds the winner in 46–49% of tests (random 33%, GPT-4 38%) [[P]](https://arxiv.org/html/2406.02611v3) |
| 10 brands, ~35 ads each | Overall ranking 7% above the best baseline; on CTR a small network on embeddings does as well [[P]](https://aclanthology.org/2026.acl-industry.28/) |
| 1.7M product creatives, random logs | Visual model +9.1% simulated CTR against random; with a bandit +12.5% [[P]](https://arxiv.org/abs/2102.04033) |
| 106k organic short videos | Rank correlation 0.71 with the share still watching at 5 seconds [[P]](https://arxiv.org/abs/2509.02969) |

### 3.3 Fatigue

Analysts at Meta put conversion likelihood about 45% lower after four repeat exposures. Ads Manager reportedly shows "Creative limited" when cost per result is above past ads, and "Creative fatigue" at twice the past cost [[S]](https://ppc.land/creative-fatigue/). The API webhook sends LOW, MEDIUM or HIGH without published thresholds [[P]](https://developers.facebook.com/documentation/ads-commerce/marketing-api/ads-webhooks/creative-fatigue). A survival model on 1M creatives ranked lifetimes well, but about 80% were stopped within a week, so it partly predicts operators' decisions [[P]](https://arxiv.org/abs/2204.11588).

## 4. Public datasets

Treat "not stated" as no permission for commercial use until the owner confirms otherwise.

| Dataset | Size | Signal | Licence | Use for us |
|---|---|---|---|---|
| [Upworthy Archive](https://upworthy.natematias.com/) | 32,487 A/B tests | Randomised CTR on headlines and images | CC BY 4.0 [P] | Best practice set for shrinkage, false discovery, bandits. Drop [flagged tests](https://upworthy.natematias.com/2024-06-upworthy-archive-update.html) from 25 Jun 2013 to 10 Jan 2014 |
| [CreativeRanking](https://github.com/alimama-creative/A_Hybrid_Bandit_Model_with_Visual_Priors_for_Creative_Ranking) | 500,827 products, 1.7M creatives | Randomised CTR logs | Not stated [P] | Closest to Shopping images |
| [Open Bandit](https://research.zozo.com/data.html) | 26M rows | Random and Thompson logs with probabilities | Research use; code Apache-2.0 [P] | Off-policy exercises |
| [Criteo Uplift](https://huggingface.co/datasets/criteo/criteo-uplift) | 14M rows | Random treatment, visits, conversions | CC BY-NC-SA 4.0 [P] | Uplift practice; no creatives |
| [CriteoPrivateAd](https://huggingface.co/datasets/criteo/CriteoPrivateAd) | 10–100M rows | Clicks, visits, sales | CC BY-SA 4.0 [S] | Conversion modelling |
| [KuaiRand](https://kuairand.com/) | 322M interactions, 1.19M random exposures | Watch time, likes | CC BY-SA 4.0 [P] | Debiasing |
| [KuaiRec](https://kuairec.com/) | 1,411 × 3,327, nearly complete | Watch ratio | CC BY-SA 4.0 [P] | Offline evaluation |
| [SnapUGC](https://github.com/dasongli1/SnapUGC_Engagement) | 120,651 videos (2025 challenge) | Share still watching at 5 seconds | Not stated [P] | Hook research; organic |
| [MicroLens](https://github.com/westlake-repl/MicroLens) | Up to 1M users, raw video | Likes, views | Not stated [P] | Video embeddings |
| [SMP-Video](https://huggingface.co/datasets/smpchallenge/SMP-Video) | 6,000 videos | Popularity | Community; commercial use needs registration [P] | Small benchmark |
| [Pitt Ads](https://people.cs.pitt.edu/~kovashka/ads/) | 64,832 images, 3,477 videos | Topic, sentiment, strategy | Not stated [P] | Tag taxonomy |
| [AdsQA](https://github.com/TsinghuaC3I/AdsQA) | 1,544 ad videos | Questions on ad meaning | Not stated [P] | Testing the tagger |
| [AdParaphrase v2](https://huggingface.co/datasets/cyberagent/AdParaphrase-v2.0) | 16,460 Japanese pairs | Human preference | CC BY-NC-SA 4.0 [P] | Method only |

I found no open dataset linking paid social video ads to retention, CTR and conversion. Our own ledger is the asset.

## 5. Recommendations

### 5.1 What is honest at this scale [U]

| One tenant, tens to low hundreds of creatives | Needs pooled or external data | Needs randomisation at any volume |
|---|---|---|
| Shrunk rankings with intervals; stopping clearly bad ads; hook and CTR tests of 2–4 concepts; orders by concept family | Pre-launch ranking; starting averages by category; fatigue curves | "This tag causes sales"; incremental ROAS; proof that the learning loop works |

### 5.2 MVP: measure honestly

- **Creative ledger** across Meta and Google feed assets: file hash, `concept_id`, tags with tagger version, raw daily counts, spend, placement, age/gender mix, optimisation goal, attribution setting, learning status.
- **Record automatic edits.** Advantage+ enhancements can change what people see. Switch them off per feature (`enroll_status: OPT_OUT`) in clean tests [[P]](https://developers.facebook.com/blog/post/2025/01/17/marketing-api-v22-impacts-to-advantage-plus-creative-enhancements/).
- **Make "not enough data" a normal result** in interface and API.
- **Size every test before launch.** At a $10 CPM, about $300 per variant shows a 20% CTR change; a 20% order change needs $14k. Refuse tests that cannot reach their minimum effect.
- **Meta test template:** one variable; same goal, budget, schedule and audience; manual placement; then compare the age/gender mix. Static images and frequency near 1 cut imbalance to 0–2.8%, but on only 20 tests [[P]](https://arxiv.org/html/2508.21251v1).
- **Respect the learning phase:** about 50 optimisation events a week, budget increases of at most 20% a day [[P]](https://developers.secure.facebook.com/documentation/games/acquire/click-to-play-ads/budget). Significant edits restart it [[P]](https://developers.facebook.com/docs/marketing-api/reference/ad-campaign-learning-stage-info).
- **Keep attribution types in separate columns.** Meta's incremental attribution is a model; Meta claims +24% incremental conversions without publishing a method [[P]](https://about.fb.com/news/2026/01/2026-ai-drives-performance/). Its 7- and 28-day view windows have returned no data since 12 January 2026 [[P]](https://developers.facebook.com/documentation/ads-commerce/marketing-api/out-of-cycle-changes/occ-2025.md).

### 5.3 Advanced: learn across concepts

- Fit the tag model on hook and CTR first, where data is dense. Treat orders as a weak second signal.
- Allocate weekly. Discount old data, and treat recent conversions as incomplete: in Criteo data 35% arrived within an hour, but 13% took over two weeks [[P]](https://arxiv.org/abs/1706.09186).
- Keep 20–30% of budget for new ads, as Meta recommends [[P]](https://www.facebook.com/business/news/three-steps-to-optimize-your-performance-with-creative-diversification).
- Run one lift study before trusting any platform's ROAS.

### 5.4 Research Lab: exercises that teach the methods

1. Shrinkage, false discovery and Thompson sampling on Upworthy.
2. Model prior plus bandit: 8.7% more clicks than plain A/B testing at short horizons [[P]](https://arxiv.org/html/2406.02611v3).
3. Visual ranker on CreativeRanking (PyTorch), with ridge and CatBoost as rivals.
4. Off-policy evaluation on Open Bandit, then a bandit with logged probabilities on our own landing page.

### 5.5 Data gates

| Capability | Turn on when | Basis |
|---|---|---|
| Shrinkage and intervals | Day 1, with ≥95% of spend mapped to a concept | [U] |
| "A beats B" on orders | ≥100 orders per arm (sees +44%), ≥200 (+30%), ≥430 (+20%) | §2 |
| Fatigue alert | ≥10k impressions per window and a CTR drop ≥30%, or the webhook | [U] |
| Tag effects | ≥60 concepts; ≥21 per tag value for +30%, ≥43 for +20%; double at ~10 events per concept | [U] |
| Ranker in shadow mode | ~300 concepts with ≥100 clicks | [U] |
| Ranker filters drafts | Rank correlation ≥0.3 on ≥85 newer concepts (125–175 if results are noisy) | [U] |
| CatBoost replaces ridge | ≥300–500 concepts, 20–50 events per feature, better out-of-time | [S]/[U] |
| Fine-tuned ranker | ≥10k same-campaign pairs; published work used 37k or more | [U]/[P] |
| Cross-tenant pooling | ≥10 consenting tenants, matched by similarity, beats own-data model | [P] for 10 brands |
| Budget bandit | ≥50 conversions a week per arm, and ≥80% of conversions arrive before the decision | [U] |
| Google lift study | ≥$5,000 and ≥1,000 conversions | [P] |
| Predicting lift from past lift tests | ≥400 randomised tests (R² 0.72; with 50, 0.37) [[P]](https://arxiv.org/abs/2304.06828), so never one tenant | [P] |
| Off-policy evaluation, RL | Own surface, logged probabilities, effective sample ≥430 conversions for +20% | [U] |

### 5.6 Feedback loop into generation [U unless linked]

1. **Hypothesis card before launch:** one change, one primary metric, minimum effect, sample size, stop date.
2. **Shrink first,** then limit false discoveries across the batch (Benjamini–Hochberg correction, 10%).
3. **Confirm in a second test.** An analysis of 2,766 experiments recommends two-stage designs [[P]](https://ideas.repec.org/a/inm/ormnsc/v68y2022i9p6762-6782.html).
4. **Store each learning with a status** (idea, signal, confirmed), interval, scope and expiry date. Only confirmed ones guide the generator, and only as soft hints.
5. **Control stream:** make 20% of concepts without learnings. Proving the loop is 20% better takes about 133 concepts in total, or 183 at 30 events each.
6. **Diversity metric:** average embedding distance between live concepts. Stop reusing learnings when it falls.

## 6. Traps and myths

- **"Our AI score is 90–95% accurate."** I found no independent audit of such claims [[S]](https://novoads.ai/blog/ai-creative-scoring). One co-produced case study reports "81% predictive" without defining it [[P]](https://mmaglobal.com/documents/kroger-study-predictive-creative-scoring-leads-real-ecommerce-outcomes). Ask for pairwise accuracy, out-of-time, on ads from one campaign.
- **"Creative drives 49% of sales."** That is a modelled share from about 450 packaged-goods campaigns [[S]](https://info.ncsolutions.com/blog/the-right-five-keys-to-unlock-advertising-effectiveness), not a figure for this business.
- **"The test was significant, so it is true."** If 70% of ideas do nothing and power is 20–50%, 19–37% of significant results are false [U]. A commercial testing platform showed 18–25% [[P]](https://ideas.repec.org/a/inm/ormnsc/v68y2022i9p6762-6782.html).
- **"Causal ML on platform logs replaces experiments."** On 663 Facebook experiments the true median lifts were 29/18/5% down the funnel; double machine learning said 83/58/24% [[P]](https://arxiv.org/abs/2201.07055).
- **"Synthetic buyers can replace tests."** They reproduced survey answers well [[P]](https://arxiv.org/abs/2510.08338), but that study did not check sales. Raw model predictions recovered only 39% of a real test effect [[P]](https://engineering.atspotify.com/2026/8/when-can-llms-replace-humans-in-a-b-tests/). In a small study a ten-persona panel picked headlines worse than one generic reader [[P]](https://arxiv.org/abs/2609.25010).
- **"Experts know what works."** Practitioners barely beat chance at predicting persuasive messages [[P]](https://isps.yale.edu/research/publications/isps24-25). Expert ideas need the same test.
- **"We can train RL on ad logs."** Platforms do not export the probability of showing each ad, so off-policy methods are not valid on their reports [U].
- **"Winner = most spend."** In a 578,750-ad benchmark, a winner is defined by spend, not by return [[S]](https://runneth.com/library/research/creative-benchmarks-2026/methodology).
- **"Meta merges ads that are 60% similar."** I found no Meta source for a number. Its latest retrieval post does not mention similarity [[P]](https://engineering.fb.com/2026/10/28/ml-applications/meta-andromeda-next-gen-ads-retrieval-gpu-co-design/).
- **"AI ads win" and "AI ads lose".** One firm's Instagram test had AI images at 0.98% CTR against 0.65% for a designer [[P]](https://www.eurekalert.org/news-releases/1141025). A ten-brand survey test scored AI versions 5 points below its sales benchmark and human ads 11 above [[P]](https://www.eurekalert.org/news-releases/1129874). Both come from press releases. Another experiment reports up to +19% CTR for fully AI-made ads, no gain for AI-edited ones, and −31.5% once AI use is disclosed [[P]](https://www.stern.nyu.edu/experience-stern/faculty-research/ai-advertising-paradox).

## 7. Could not verify

- The true spread between creatives in this or any similar account. Every [U] number using 0.3 changes with it.
- How much of result variance comes from creative rather than audience, bid or offer.
- Whether Performance Max asset tests cover Shopping traffic; the help page does not say.
- Availability of Shopping title and image tests: a small pilot was reported in January 2026 [[S]](https://www.seroundtable.com/google-ads-ab-tests-shopping-ads-40768.html).
- Meta's cell limit: one official page says 2–7 ads [[P]](https://developers.facebook.com/documentation/ads-commerce/marketing-api/guides/split-testing), another 2–5 cells [[P]](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-study.md).
- What the API's `incrementality` attribution value returns: the reference lists it without explanation [[P]](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-account/insights).
- Primary text of Meta's fatigue analysis, Meta Help Center definitions, and the full events-per-variable paper: pages were blocked.
- Effect sizes of a 2026 trial reporting that AI video ads raise attention but convert less [[S]](https://scholars.hkbu.edu.hk/en/publications/attention-without-conversion-ai-generated-versus-human-created-vi/).

## 8. Sources

Linked above. Read these in full, in order:

1. [Divergent delivery in Meta A/B tests](https://arxiv.org/html/2508.21251v1): what a platform test can prove.
2. [Why multiple comparisons are less of a problem with multilevel models](https://arxiv.org/abs/0907.2478): the idea behind shrinkage.
3. [Be careful when interpreting predictive models](https://shap.readthedocs.io/en/latest/example_notebooks/overviews/Be%20careful%20when%20interpreting%20predictive%20models%20in%20search%20of%20causal%20insights.html): SHAP against causality, with code.
4. [Ranking ads under data scarcity](https://aclanthology.org/2026.acl-industry.28/): the closest published setting to ours.
5. [Offline ranker plus online test, 50 messages](https://arxiv.org/html/2607.23696): how to size a slate.
6. [LLM priors with bandits](https://arxiv.org/html/2406.02611v3): works on open Upworthy data.
7. [Predicting incrementality from experiments](https://arxiv.org/abs/2304.06828) and [the limits of observational methods](https://arxiv.org/abs/2201.07055).
8. [Visual priors for creative ranking](https://arxiv.org/abs/2102.04033): model plus bandit on product images.
9. [Economics of measuring ad returns](https://ideas.repec.org/a/oup/qjecon/v130y2015i4p1941-1973.html): why ROI intervals are so wide.
10. [Contextual bandit inside an ad platform](https://arxiv.org/abs/2009.07899) and [hierarchical bandit for creatives](https://arxiv.org/abs/2610.36020).

Also read: [annotated creative pairs](https://arxiv.org/html/2508.12628), [separating algorithm from creative](https://arxiv.org/abs/2605.23706), [choosing proxy metrics](https://arxiv.org/abs/2309.07893).
