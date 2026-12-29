# 03. Ad policy, AI-transparency law and compliance

As of 28 December 2026. Research notes, not legal advice.

**Evidence marks.** [P] primary page opened and read. [S*] the primary page's own text, seen only through a search index because the page renders empty to a fetcher; open it in a browser before hard-coding a rule. [S] secondary source. [U] unverified, or my inference. IDs such as M1 or T1 point to section 7.

> **Correction by the coordinator, 2026-12-28.** Row "Cabinet Resolution 1200" in table 3.1 is out of date. Resolution 1559 of 3 December 2025 postponed the licensing and sales requirements for body armour until after martial law ends ([Mind, 8 Dec 2025](https://mind.ua/news/20298312-novi-pravila-dlya-rinku-bronezahistu-postavili-na-pauzu-uryad-perenis-stroki)). I did not find the official text of either resolution; confirm the status with a lawyer.

## 1. Key findings that change the architecture

1. **Tenant isolation of ad data is a platform rule.** Meta wants each advertiser's data kept separate. Unless product terms allow otherwise, it may be used only in aggregate, anonymous form to assess that advertiser's performance, and not mixed with campaigns on other platforms [P M8 §10.7]. Plan one performance model per tenant. Treat cross-tenant benchmarks and a blended Meta + TikTok training set as blocked until confirmed [U]. Google wants its metrics shown separately and written client consent before account data is redistributed [P G13].
2. **The product is an AI Act "provider" once it is offered in the EU or its output is meant for use there,** even from Ukraine. Unforeseeable downstream use alone does not count [P E2 §10]. No grace period is left: Art. 50 applies since 2 August 2026, and the extension for older systems ended on 2 December 2026 [P E1]. Build a final-export stage that marks output, plus a way for anyone to check the mark.
3. **Tenants are "deployers", and realistic AI presenters are deepfakes** even when they copy no real person. A synthetic influencer testing a sponsored product gets no creative exemption, and machine-readable marks do not replace the visible label [P E2 §§113–124].
4. **Labels need a geo × platform rule engine with effective dates.** The EU, New York and Pennsylvania rules apply now, California follows on 1 January 2027, and each has a different trigger (3.1).
5. **Disclosure is a data field as well as pixels.** Google Ads, DV360 and TikTok expose attestation fields; Meta reads embedded metadata (2.3). Keep one `ai_disclosure` record per asset and map it to each platform.
6. **Meta is the widest channel for tactical goods.** TikTok is mostly closed to military gear, and Google has no clause for many items (2.1). Classify SKU × platform × country and send "unclear" to a person.
7. **War framing is a separate gate.** TikTok, Google and Unity all prohibit commercial exploitation of conflicts [P T2, G6, UN1]. A permitted power station can fail because of its headline or image.
8. **One bad ad can hurt a whole business.** Meta can restrict connected users, Pages and business portfolios, and creating replacement accounts is itself a violation [S* M7]. Google escalates from a warning to 3-day and 7-day holds, then suspension [P G7]. So: no automatic resubmission, no shared ad accounts, human approval.
9. **Route models by licence and policy as well as quality.** Several strong models exclude military purposes, competing products or the EU (2.4). Wan 2.2 and Qwen-Image are Apache-2.0 [P L13, L14].
10. **Do not infer emotion, age or gender from faces or voices.** The Commission's draft high-risk guidelines list voice-based mood scoring of call-centre customers as high-risk, but say merely observing a smile is not emotion recognition [P E6, draft]. Sorting faces by age or gender triggers a duty to inform the people concerned [P E2 §§103–105]. Tag what is visible, not the feeling.
11. **Competitor ads are for analysis, not generation.** Meta forbids automated collection outside its APIs without written permission [P M10]. Never use competitor assets as references or LoRA data, and run a similarity check before approval.
12. **Defence-adjacent data leaves the system only after redaction.** Ukraine has no EU adequacy decision [P E11], zero retention at LLM vendors needs approval [P R1, R2], and order data can reveal units and locations (3.4).

## 2. Platform and provider rules

### 2.1 Policy matrix

"Unclear" means I found no clause naming the item. It does not mean allowed.

| Category | Meta ads | TikTok ads | Google Ads | AppLovin / Unity |
|---|---|---|---|---|
| Firearms, gun parts, ammunition, explosives | Prohibited [S* M1] | Prohibited, incl. BB and paintball [P T1] | Prohibited, incl. airsoft and parts that enhance a gun [P G1, G2] | Prohibited [P AL1, UN1] |
| Weapon optics and lights | Prohibited, "optics and flashlights" [S* M1] | Not named; treat as gun parts [U] | US Search-only pilot for sights since October 2026; prohibited elsewhere [P G3] | AppLovin prohibited [P AL1]; Unity not named |
| Other optics (binoculars, handheld thermal) | Unclear | Unclear | Unclear | Unclear |
| Body armour, helmets | Restricted: protective vests, 18+ [S* M1] | Prohibited: police/military vests [P T1] | Unclear [P G1, G2] | Unclear |
| Holsters, pouches | Restricted: 18+ [S* M1] | Prohibited as military accessories [P T1] | Unclear | AppLovin prohibits holsters [P AL1]; Unity unclear |
| Military or tactical clothing, boots | Restricted: 18+ [S* M1] | Prohibited if police/military; general-use goods may pass [P T1] | Unclear | AppLovin prohibits weapon-concealment gear [P AL1] |
| Drones/UAV | Unclear | Unclear; toy drones not to minors [S* T10] | Unclear | Unclear |
| Signal jammers | Prohibited [S* M3] | Not named for ads; banned in TikTok Shop [S* T7] | Radar jammers prohibited, others not named [P G5] | Unclear |
| Passive drone detectors | Unclear | Unclear | Unclear | Unclear |
| Medical, first aid | No tourniquet clause found; crisis clause covers vital supplies [S* M4] | Restricted in Ukraine: regulator approval, 18+ [P T3] | Restricted: local law, some certification [S* G14] | Not checked |
| Knives, tasers, pepper spray | Prohibited as weapons; item list not confirmed [S* M1] | Prohibited; utility knives may pass, but the wider 18+ knife exception does not list Ukraine [P T1] | Prohibited if designed to injure [P G1] | Knives prohibited [P AL1, UN1] |
| War or crisis framing | Exploiting crises prohibited; war not named [S* M4] | Profiting from wars prohibited; soldiers only in respectful, non-political form [P T2] | Exploiting, dismissing or condoning prohibited [P G6] | Unity prohibited [P UN1]; AppLovin unclear |
| Fundraising | Unclear; may count as a social-issue ad [U] | Unclear; awareness of war victims may pass [P T2] | Restricted: charities, politicians and parties, tax-exempt status on the page [P G8] | Not checked |
| Power stations, ordinary goods, apps | No restriction found | No restriction found | No restriction found | No restriction found |

Engineering defaults [U]: treat every jammer as prohibited everywhere, and keep detectors in a separate class so they are not confused with jammers. "Unclear" means human decision and no automatic publishing.

- Landing pages count too: AppLovin applies its rule to them explicitly [P AL1].
- Meta bans weapons pointed at the viewer [S* M2].
- Meta Shops and Marketplace follow a separate, stricter policy that also bans scopes, knives and airsoft [P M5].
- Social-issue and political ads need authorisation on Meta and no longer run in the EU [S* M6]. TikTok bans paid political ads [P T11].
- TikTok ads were unavailable in Ukraine after the full-scale invasion and returned in April 2025 [S T9].

### 2.2 Is analysing such ads a problem?

I found no clause that bars analysing your own past ads, including rejected ones [U]. The risk is in how data is collected and combined:

- Meta requires written agreements with service providers that receive Platform Data, and deletion once it is no longer needed [P M9]. An LLM vendor that receives such data would be one of them [U].
- From 3 February 2027, ad-buying tools must on request disclose Meta spend, fees and campaign settings, and must show Meta reporting separately [P M8].

### 2.3 AI-disclosure rules and technical hooks

| Platform | Rule | What the tool does |
|---|---|---|
| Meta | Detects third-party AI from industry-standard signals and shows "AI info"; no general advertiser duty stated [P M11]. Social-issue ads must disclose photorealistic AI [S* M6] | Keep both C2PA and IPTC `DigitalSourceType`: one source says Instagram reads IPTC only [S M12]. No API disclosure field found in v26.0 [S* M13] |
| TikTok | Fully or significantly AI-made media must be labelled, or the ad is rejected or restricted. Background edits and denoising are exempt [P T4] | Ads Manager toggle for non-Spark ads; copying a campaign resets it [P T5]. API: `aigc_disclosure_type=SELF_DISCLOSURE`; the default is `NOT_DECLARED` [S* T6] |
| Google, YouTube | Overlay label when targeting the EU, India, South Korea, Türkiye, Vietnam, or US CA/NY/PA [P G10]. No guarantee of legal compliance [P G9] | `synthetic_content_info.advertiser_attestation` on Asset and Ad, writable since 22 July 2026 (v23 and later) [P G11]. DV360 `syntheticContentAttestationStatus` cannot be unset [P G12]. Turn off image enhancements that may crop your own label. Google's own tools add SynthID and C2PA [P G10] |
| AppLovin, Unity | No AI-disclosure rule found [P AL1, UN1] | The law still applies, so embed the label in the creative |

### 2.4 AI providers and model licences

None states a rule on marketing tactical clothing, drones or detectors. HeyGen and Kling name promoting or selling weapons.

| Provider | Relevant text | Use here |
|---|---|---|
| OpenAI (17 Dec 2026) | Bans weapons development, procurement or use; national-security work needs approval [P L1] | Analysis looks fine; ask before writing military-niche copy [U] |
| Anthropic (8 Dec 2026) | Bans weapon design, weaponised drones, illegal sales [P L2] | Same [U] |
| Google (17 Dec 2024) | No weapons item; bans illegal goods and passing AI off as human [P L3] | Same [U] |
| Black Forest Labs (4 Aug 2026) | Bans "any military, surveillance or law enforcement purpose" [P L4]. FLUX [dev] also bars commercial use without a paid licence [P L5] | Civilian products only; avoid for military-niche tenants until confirmed [U] |
| LTX-2 | Bans military use, and products competing with its owner at any revenue [P L6] | Exclude: an ad-video SaaS may compete [U] |
| HunyuanVideo-1.5 | Output may not be used in the EU, UK or South Korea; no military use [P L7] | Exclude |
| HeyGen (25 Jul 2024) | Restricts weapons promotion; avatar consent required [P L8] | Civilian goods, consent on file |
| ElevenLabs (9 Oct 2026) | Bans acquiring weapons, deceptive ads, voices without consent [P L9]. Music may be used in online ads; film, TV and radio need Enterprise [P L10] | Civilian ads |
| Kling | Bans selling firearms, ammunition, controlled weapons [S* L11] | Civilian goods |
| Runway (6 Mar 2026) | No weapons clause; bans deception and impersonation [P L12] | Civilian goods |
| Wan 2.2, Qwen-Image | Apache-2.0; no territory or military limit on the model cards [P L13, L14] | Default self-hosted choice on licence grounds |

## 3. Legal obligations

### 3.1 Table

| Rule | Who | From | What the system must do |
|---|---|---|---|
| EU AI Act Art. 50(2), marking | Provider (you) | 2 Aug 2026; older systems 2 Dec 2026 [P E1] | Mark final image, audio, video and longer text; offer detection. You may rely on upstream marks but stay responsible [P E2 §§74–78]. Production intermediates, minor crops, colour fixes and background deletion are exempt [P E2 §§68, 92] |
| Art. 50(4), visible label | Deployer (tenant, agency) | 2 Aug 2026 | Label realistic AI people, and AI product images that make the item look better than it is. A real product on an AI background is fine if not misleading [P E2 §116] |
| Art. 50(3) and Annex III | Deployer, provider | 2 Aug 2026; high-risk duties 2 Dec 2027 [P E1] | Leave out emotion recognition and face-based age or gender sorting. Also leave out targeted job ads and political-ad targeting, both high-risk in the draft guidelines [P E6] |
| Art. 5(1)(ba), (bb) | Provider, deployer | 2 Dec 2026 [P E1] | Safeguards against non-consensual intimate imagery and child-abuse material, including on self-hosted models |
| New York GBL §396-b(3) | Business that creates the ad, with actual knowledge | 9 Jun 2026 | Conspicuously disclose synthetic performers; $1,000, then $5,000. Audio-only ads exempt [P N1] |
| Pennsylvania Act 99 | Advertiser | 21 Dec 2026 | Disclose synthetic content that gives a false impression of the goods, with or without people; up to $3,000 [S N3] |
| California SB 1050 | Whoever creates and publishes the ad | 1 Jan 2027 | Near-prescribed wording for prominent synthetic performers, audio included; private suits possible [S N5] |
| US FTC 16 CFR 465 | Advertiser, agency | 21 Oct 2024 | An avatar may voice only a genuine testimonial [P N6]; up to $53,088 per violation (2025 figure) [S N7] |
| EU UCPD Annex I | Trader | In force | Never pose as a consumer (point 22) [P E9]; no false reviews or endorsements (23b, 23c) [S E10] |
| UK DMCC Act, CAP Code | Trader | 6 Apr 2025 | No fake or AI-written consumer reviews [S* K1] |
| Ukraine, Advertising Law Art. 23 | Advertiser, publisher | In force | Weapons only in specialist media, weapon shops or exhibitions; the Cabinet sets rules for military equipment [P UA1, 2017 text] |
| Same law, Art. 21 | Advertiser | In force | Medical devices: self-treatment warning on at least 15% of the ad; no doctors, testimonials, guarantees or injury images [S UA2, older text] |
| Same law, Art. 8 | Advertiser, producer | In force | Written or electronic consent for a person's image; fines of five times the ad's cost, doubled on repeat [S UA3] |
| Ukraine, Cabinet Resolution 1200 | Sellers of body armour and protective gear | 4 Dec 2025 | Interior Ministry licence; sale to private buyers unclear [S UA4]. Hold these SKUs until the tenant confirms |

**Penalties.** Art. 50 breaches cost up to €15M or 3% of worldwide turnover, whichever is higher; for SMEs, whichever is lower [P E2 §152].

**Code of Practice** (final 10 June 2026). Voluntary but recognised as adequate. It asks for signed metadata plus an invisible watermark on images, audio and video, and a watermark on text over 200 tokens. Logging alone is not enough, and incoming marks must be preserved [P E3]. OpenAI, Google, Microsoft, Meta, Anthropic, Mistral, Black Forest Labs and Synthesia have signed; the list I saw did not include HeyGen, Runway, ElevenLabs, Kling or Adobe [P E4]. So do not assume that upstream output is already marked. EU label icons are free but optional, and do not prove compliance [P E5].

**High-risk?** Generating ordinary ad creatives does not appear in Annex III [U]. Transparent persuasive advertising is not a prohibited practice as such [S E7]. Art. 4 asks you to support staff AI literacy, with no fixed level [P E1].

**Coming.** The Digital Fairness Act proposal (11 November 2026) would ban profiling-based ads aimed at known children or using special-category data [S E8]. Ukraine's deepfake-advertising bill 12253 awaits its second reading [S UA3], and its AI law is still being drafted [P E13].

### 3.2 What this means for "AI UGC avatars"

- Allowed: a labelled AI **presenter** who reads verifiable brand claims.
- Not allowed: an AI **customer** telling a personal story, unless a real customer said it and the evidence is on file.
- Never: a doctor in Ukrainian medical ads, a soldier selling goods on TikTok, or a real person's likeness without written consent.

### 3.3 Copyright

- **Protection.** In the US, prompts alone are not enough, but human selection, arrangement and edits can be protected [S* N8]; the Supreme Court declined the Thaler case in March 2026 [S N9]. Ukraine grants a 25-year sui generis right in computer-generated objects [S UA5]. Log human edits per asset.
- **Analysing competitor ads.** EU text-and-data mining is allowed unless rights are reserved. A German appeal court held that a natural-language opt-out was not machine-readable [S E16]. The CJEU Advocate General (3 November 2026) treats training as generally covered; judgment is pending [S E15].
- **Near-copies.** The UK Court of Appeal (10 December 2026) held that weights containing no copies are not infringing copies, which makes memorisation evidence decisive [S N10]. A Munich court held in November 2025 that memorised lyrics are reproductions and the operator answers for outputs; an appeal is pending [S N11].
- **LoRA.** Train only on assets the tenant owns or has licensed for training, with model releases.
- **Music.** Businesses may not use TikTok's general library; its Commercial Music Library covers TikTok activity [P T8]. Meta's Sound Collection covers Meta products only [S M14]. Store licence scope per track.

### 3.4 Personal data and OPSEC

- **Transfers.** Without adequacy for Ukraine [P E11], EU tenants need standard contractual clauses and a transfer assessment. The Commission's November 2026 report calls Ukraine's own framework insufficient, with 2022 bills still pending [P E13]; Law 2297-VI still governs local customer data [S UA6].
- **CRM joins.** Meta bars using its data to build or enrich user profiles [P M8]. Join leads to ads by ad or campaign ID, keep aggregates, and leave contact fields out of the analytics store.
- **Reviews.** Keep the text, product and source link; drop author names [U].
- **Faces.** A photo is biometric data only when processed to uniquely identify a person (GDPR recital 51) [S E12, text mirror]. So build no face embeddings and no face search.
- **OpenAI.** No training on API data by default; logs kept up to 30 days; zero retention needs approval and never covers the Files or Batch endpoints [P R1].
- **Anthropic.** Opus 5.6 and the Fable models require 30-day retention unless exempted; the Files API is not covered by zero retention [P R2].
- **Google.** The paid tier is not used to improve products, and serving EEA, UK or Swiss users requires it [P R3].
- **OPSEC.** Ukraine's Criminal Code Art. 114-2 punishes unauthorised disclosure of force locations and weapon movements [S* UA7]. CERT-UA logged 3,137 incidents in the first half of 2026, 9% in security and defence [S UA8]. Treat as sensitive [U]: military buyers, delivery addresses, order volumes and stock, supplier names, photo geotags, soldiers' faces, call transcripts, ad-account tokens.

## 4. Compliance requirements by tier

**MVP (read-only analysis, manual export)**

- Official APIs with read-only scopes; no scraping. Store, encrypt and delete per tenant. Show each platform's metrics separately.
- SKU registry with a policy class per platform and country, a source URL and a review date.
- Generation allow-list: civilian and neutral demo goods only. Military classes are analysis-only.
- Asset ledger: origin, model and version, prompt, licence, consent, human edits, reviewer, `ai_disclosure`.
- Export writes signed C2PA and IPTC metadata; visible-label template for realistic AI people.
- Redaction before any external model: names, phones, addresses, EXIF, unit identifiers, faces.
- Sub-processor register, data-processing agreements, retention timers.
- Safety filter for sexual content and minors on every generation route.
- If any MVP output is meant for the EU, the watermark and detection page below move into the MVP.

**Advanced (publishing, avatars, EU tenants)**

- Versioned geo-label rules; publishing is blocked if a required attestation is missing.
- Write each platform's disclosure field, read it back, and set it again after every campaign copy.
- Invisible watermark, public detection page, and terms that forbid removing marks.
- Text and image check for war, urgency and medical claims; landing-page check.
- Circuit breaker per ad account: a rejection stops the queue and calls a person. Two-person approval for restricted classes.
- Evidence store for testimonials, avatar and voice consents, music licences.
- Meta spend, fee and settings disclosure ready by 3 February 2027.
- Standard contractual clauses; recruitment and political campaigns excluded.

**Research Lab**

- Dataset register with a rights basis per item; separate tenant opt-in for training; no competitor assets in LoRA sets.
- Model registry with licence fields: commercial use, field of use, territory, revenue cap, competition clause. No entry, no run.
- Memorisation and similarity tests before promoting a fine-tune. Shipping one under your own name can make you the provider of a new system [P E2 §11].
- No emotion or identity inference on real people. Outputs stay unpublished and marked.

## 5. Traps and myths

- **"C2PA satisfies the law."** It does not replace the visible label on deepfakes [P E2 §117].
- **"AI marking starts in December 2027."** Some law-firm summaries say so, but the Official Journal text says 2 December 2026, and only for older systems [P E1].
- **"We are in Ukraine, so EU rules do not apply."** They follow the output into the EU [P E2 §§10, 13].
- **"The platform added a label, so we are compliant."** Google says its setting guarantees nothing [P G9].
- **"No visible label needed means no marking needed."** A real product on an AI background may skip the label, while the generated image still needs machine-readable marking [U, from E2 §§91–92, 116].
- **"FLUX [dev] is open source."** It is a non-commercial licence with a military ban [P L5].
- **"US state laws are the same."** New York and California look at performers, Pennsylvania at the impression of the goods.
- **"Meta allows vests, so we can sell vests."** The platform rule and Ukrainian trade licensing are separate checks.

## 6. Could not verify, or needs a lawyer

- Meta's weapons, crisis, jammer and social-issue pages did not open. Read them in a browser first.
- How each platform treats drones, detectors, non-weapon optics and (on Google) body armour. Ask platform support in writing.
- Whether a pseudonymised cross-tenant model fits Meta's "aggregate and anonymous" condition. The developer policy does not mention AI or benchmarks.
- Whether Meta treats Ukrainian army-fundraising or war-related ads as social-issue ads.
- The current text of the Ukrainian Advertising Law (edition of 31 July 2026). Whether optics, drones, detectors or armour count as weapons or military equipment under Art. 23.
- Status of Resolution 1200, and of bill 9128 on military symbols in advertising.
- Whether tactical-goods copy counts as weapons "procurement" for OpenAI, or a "military purpose" for Black Forest Labs. Ask for written answers.
- Whether you are the provider when you only orchestrate third-party models, and whether a Ukraine-only release stays outside the AI Act.
- Meta Ad Library API coverage of ordinary commercial ads: sources conflict.
- TikTok's `aigc_disclosure_type` limits: documentation seen only through search.
- Not researched: TikTok's account-penalty ladder, copyright in AI output under EU law, export control for thermal optics and drones, label laws in India, South Korea, Türkiye and Vietnam.

## 7. Sources

**Meta.** M1 weapons: https://transparency.meta.com/policies/ad-standards/restricted-goods-services/weapons-ammunitions-explosives/ · M2 violent content: https://transparency.meta.com/policies/ad-standards/objectionable-content/violent-graphic-content/ · M3 jammers: https://transparency.meta.com/policies/ad-standards/business-assets/Cybersecurity/ · M4 crises: https://transparency.meta.com/policies/ad-standards/restricted-goods-services/commercial-exploitation-of-crises-and-controversial-events · M5 commerce: https://www.facebook.com/policies_center/commerce/weapons_ammunition_and_explosives · M6 social issues: https://transparency.meta.com/policies/ad-standards/SIEP-advertising/SIEP/ , https://about.fb.com/news/2025/07/ending-political-electoral-and-social-issue-advertising-in-the-eu/ · M7 enforcement: https://transparency.meta.com/policies/ad-standards/business-assets/evading-enforcement , https://www.facebook.com/business/help/975570072950669 · M8 developer policies (1 Dec 2026): https://developers.facebook.com/devpolicy/ · M9 Platform Terms: https://developers.facebook.com/terms · M10 data collection: https://developers.facebook.com/documentation/development/terms-and-policies/automated-data-collection · M11 AI labels: https://about.fb.com/news/2025/02/gen-ai-transparency-metas-ads-products/ · M12 https://iptc.org/?p=9040 · M13 https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog/version26.0 · M14 https://usethirdchair.com/blog/meta-sound-collection-explained-for-brands-and-rights-holders

**TikTok.** T1 https://ads.tiktok.com/resources/help/article/tiktok-ads-policy-dangerous-products-or-services?lang=en · T2 https://ads.tiktok.com/resources/help/article/tiktok-ads-policy-violence-and-dangerous-activities?lang=en · T3 https://ads.tiktok.com/resources/help/article/tiktok-ads-policy-healthcare-pharmaceuticals · T4 https://ads.tiktok.com/help/article/tiktok-ads-policy-misleading-and-false-content · T5 https://ads.tiktok.com/resources/help/article/add-disclaimers-to-ads?lang=en · T6 https://business-api.tiktok.com/portal/docs/whats-new/v1.3 · T7 https://seller-us.tiktok.com/university/essay?knowledge_id=1399532709988097 · T8 https://ads.tiktok.com/resources/help/article/commercial-music-library?lang=en · T9 https://forbes.ua/innovations/vigrae-e-commerce-tiktok-vpershe-z-pochatku-viyni-povernuv-reklamu-dlya-ukraini-chomu-biznes-chekav-na-instrument-yakiy-zakrili-cherez-propagandu-26042025-29226 · T10 https://ads.tiktok.com/help/article/protecting-minors-on-tiktok-advertising-initiatives · T11 https://ads.tiktok.com/resources/help/article/tiktok-ads-policy-politics-government-and-elections?lang=en

**Google.** Policy pages are https://support.google.com/adspolicy/answer/ plus: G1 6014299 · G2 16489226 · G3 17455968 · G5 6016086 · G6 16489952 · G7 10922738 · G8 13528345 · G9 17257106 · G13 6169371 · G14 176031. Others: G10 https://support.google.com/google-ads/answer/17140115 · G11 https://developers.google.com/google-ads/api/docs/release-notes · G12 https://developers.google.com/display-video/api/guides/concepts/campaign-resources/ai-content-labels

**AppLovin, Unity.** AL1 https://legal.applovin.com/policies-demand-partners/prohibited-content-weapons-weapon-accessories/ · UN1 https://unity.com/legal/content-policy

**EU.** E1 Regulation 2026/1744: https://eur-lex.europa.eu/eli/reg/2026/1744/oj (read as https://www.ibf-solutions.com/fileadmin/dateidownloads/regulation-2026-1744.pdf) · E2 Art. 50 guidelines (5 Nov 2026): https://ec.europa.eu/newsroom/dae/redirection/document/131215 · E3 Code: https://ec.europa.eu/newsroom/dae/redirection/document/129555 · E4 signatories: https://digital-strategy.ec.europa.eu/en/news/strong-backing-code-practice-transparency-ai-generated-content · E5 icons: https://digital-strategy.ec.europa.eu/en/policies/eu-icons-labelling-ai-generated-content · E6 draft high-risk guidelines: https://www.dirittobancario.it/wp-content/uploads/2026/05/Draft-Guidelines-on-the-classification-of-high-risk-AI-Annex-III.pdf · E7 https://www.insideprivacy.com/artificial-intelligence/european-commission-guidelines-on-prohibited-ai-practices-under-the-eu-artificial-intelligence-act/ · E8 https://www.osborneclarke.com/insights/proposed-eu-digital-fairness-act-targets-addictive-design-dark-patterns-and-unfair · E9 https://www.legislation.gov.uk/eudr/2005/29/annex/I · E10 https://www.makeinfluence.com/en/academy/fake-and-manipulated-reviews-what-the-eu-omnibus-directive-bans · E11 https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en · E12 https://gdpr-info.eu/recitals/no-51/ · E13 Ukraine Report 2026: https://euneighbourseast.eu/wp-content/uploads/2026/11/ukraine-report-2026.pdf · E15 https://cms.law/en/lux/publication/artificial-intelligence-and-copyright-case-tracker/hungary-like-company-v-google-ireland-limited-3-november-2026 · E16 https://www.dlapiper.com/en/insights/blogs/mse-today/2025/robert-kneschke-v-laion

**US, UK.** N1 https://legislation.nysenate.gov/pdf/bills/2025/A8887B · N3 https://www.hklaw.com/en/insights/publications/2026/10/did-ai-touch-your-ad-pennsylvania-may-require-you-to-say-so · N5 https://www.dlapiper.com/en/insights/publications/2026/09/california-becomes-the-second-state-to-enact-a-synthetic-performer-law · N6 https://www.ftc.gov/business-guidance/resources/consumer-reviews-testimonials-rule-questions-answers · N7 https://www.venable.com/insights/publications/2025/12/ftc-signals-heightened-enforcement-of-new · N8 https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf · N9 https://www.hklaw.com/en/insights/publications/2026/03/the-final-word-supreme-court-refuses-to-hear-case-on-ai-authorship · N10 https://www.williamfry.com/knowledge/court-of-appeal-rejects-getty-appeal/ · N11 https://www.nortonrosefulbright.com/en-jp/insights/publications/2025/11/germany-delivers-landmark-copyright-ruling-against-openai-what-it-means-for-ai-and-ip · K1 https://www.asa.org.uk/advice-online/fake-consumer-reviews.html

**Ukraine.** UA1 https://www.wipo.int/wipolex/en/legislation/details/16947 , https://dpss.gov.ua/news/znai-svoi-prava-reklama-zbroi · UA2 https://kodeksy.com.ua/print/pro_reklamu/statja-21.htm · UA3 https://yur-gazeta.com/publications/practice/zahist-intelektualnoyi-vlasnosti-avtorske-pravo/dipfeyki-ta-vikoristannya-chuzhogo-oblichchya-v-reklami-pravovi-riziki-shikontentu.html · UA4 https://mind.ua/publications/20297235-tisyachi-voentorgiv-u-bunkeri-chomu-za-rishennyam-kmu-magazini-mayut-prodavati-bronezahist-za-klopota · UA5 https://yur-gazeta.com/publications/practice/zahist-intelektualnoyi-vlasnosti-avtorske-pravo/avtorske-pravo-abo-pravo-osoblivogo-rodu-pravoviy-status-obektiv-zgenerovanih-shtuchnim-intelektom.html · UA6 https://yur-gazeta.com/publications/practice/informaciyne-pravo-telekomunikaciyi/garmonizaciya-z-gdpr-novi-vimogi-do-zahistu-personalnih-danih-v-it.html · UA7 https://mod.gov.ua/explanation/informatsiina-bezpeka-chomu-zaboroneno-rozkryvaty-mistsia-roztashuvannia-viiskovykh-obyektiv · UA8 https://odessa-journal.com/public/cert-ua--ai-plays-growing-role-in-cyberattacks-against-ukraine

**Providers.** L1 https://openai.com/policies/usage-policies/ · L2 https://www.anthropic.com/legal/aup · L3 https://policies.google.com/terms/generative-ai/use-policy · L4 https://bfl.ai/legal/usage-policy · L5 https://bfl.ai/legal/non-commercial-license-terms · L6 https://ltx.io/model/license · L7 https://github.com/Tencent-Hunyuan/HunyuanVideo-1.5/blob/main/LICENSE · L8 https://www.heygen.com/moderation-policy · L9 https://elevenlabs.io/use-policy · L10 https://elevenlabs.io/eleven-music-model-specific-terms · L11 https://kling.ai/docs/community-policy · L12 https://runway.com/safety/usage-policy · L13 https://huggingface.co/Wan-AI/Wan2.2-T2V-A14B · L14 https://huggingface.co/Qwen/Qwen-Image · R1 https://developers.openai.com/api/docs/guides/your-data · R2 https://platform.claude.com/docs/en/manage-claude/api-and-data-retention · R3 https://aistudio.google.com/docs/terms
