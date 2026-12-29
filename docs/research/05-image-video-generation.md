# 05 — Image and video generation for ad creatives

Checked 2026-12-28. **[P]** = primary page opened. **[S]** = secondary source or search snippet. **[U]** = my inference or calculation. Pages were read through a summarising fetch tool, so re-read legal wording at the link before signing. Prices are USD list prices. "AA" = Artificial Analysis Elo. A "usable" clip is one a human accepts.

## 1. Key findings

1. **No model keeps a product exact, so keep the real pixels.** Human reviewers passed only 17–29% of edited product photos per model (850 products, July 2026) [P](https://photoroom.com/blog/top-editing-image-models-maintain-product-details-only-28-of-the-time). In a harder December test, graded by software, the best model passed 43%, and on 25% of requests none of 15 models passed. Picking the best of five candidates reached 66%, but the same scorer picked and graded them [P](https://www.photoroom.com/blog/which-ai-image-model-makes-the-least-ai-slop). More candidates help; they do not guarantee fidelity.
2. **FLUX 3.1 Image documents a real pixel lock.** Black mask areas are copied verbatim from the source photo [P](https://docs.bfl.ai/flux_3_1/flux31_image_edit). No other generator I opened promises this; OpenAI calls its mask guidance only [P](https://developers.openai.com/api/docs/guides/image-generation).
3. **Video still garbles packaging.** On AdSpark-Bench, Seedance 2.0 had the best on-product text, yet scored only 34 for it, against 63 for product similarity (higher is better) [P](https://arxiv.org/html/2610.10047). Kling 4.x, Seedance 2.5+ and Muse were not tested. Generate people, places and b-roll; animate the pack shot in code from the real photo.
4. **Keep Ukrainian text and speech outside the model.** I found no Ukrainian text benchmark. In a tiny Russian test, GPT Image 2.5 low got 10 of 10 lines right and Nano Banana 2 Fast got 2 [P](https://wonderslide.com/blog/infographic-small-text-image-models/). No video model page I opened lists Ukrainian speech; MiniMax H3 names 11 languages, including Russian but not Ukrainian [P](https://huggingface.co/MiniMaxAI/MiniMax-H3).
5. **Usage policy must drive routing.** Meta bars military, warfare, ITAR and firearms uses of Muse [P](https://dev.meta.ai/legal/acceptable-use-policy). OpenAI bars weapons "development, procurement, or use" [P](https://openai.com/policies/usage-policies/). The H3, FLUX 3 Klein, LTX and Hunyuan licences ban military use; Apache and MIT weights carry no such clause (2.2, 2.4). Defence-adjacent tenants need a policy class per tenant and per product, mapped to allowed providers.
6. **Model IDs expire within months.** The Sora 2 API closed on 24 September with no replacement, and gpt-image-1.5 on 1 December [P](https://developers.openai.com/api/docs/deprecations). Imagen 4 closed in August, and Veo 3.1 left the Gemini API on 22 October [P](https://aistudio.google.com/docs/deprecations); it stays on Vertex until at least May 2027 [P](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/veo/3-1-generate). Store a shutdown date for every model.
7. **Cheap hosted video removes the cost case for self-hosting.** H3 Max Turbo and H3 Lite cost $0.04/s at 768p with audio [P](https://runware.ai/minimax-h3). Self-hosting breaks even near 1,100 usable clips a month if your time is free, and near 3,300–3,600 if operations cost $1,500 a month [U, 2.5].
8. **"Open weights" often does not mean "usable in a SaaS".** The top-ranked open video model and image editor both exclude the EU, UK, South Korea and USA. Apache and MIT options trail them, except in plain text-to-image, where MIT-licensed Ming-Image-0.2-Design leads the open models (2.2, 2.4).
9. **Draft-first is now a product feature.** Kling 4.5 sells 480p drafts at $0.066/s, then renders the chosen one at 1080p for $0.246/s [P](https://runware.ai/docs/models/klingai-video-4-5-preview) with the same motion and sound [P](https://runware.ai/docs/models/klingai-video-4-5-preview/guides/draft-mode).
10. **Runware is the best single MVP integration, with fal second.** It has vendor-level prices, the FLUX mask and better data terms (2.7).
11. **Automated judges can filter but not approve.** A VLM judge scored GPT-Image-2 at 9.4/10 for product fidelity [P](https://arxiv.org/html/2610.20603), while human reviewers passed 27% of its images in the July test above. For video, the open VideoScore2 judge reaches 44% in-domain accuracy and the newest research model 52% [P](https://arxiv.org/html/2612.12565).
12. **AI images can match human ads on clicks; nothing found proves more sales.** Across 4,633 Taboola ads, CTR was equal after controls, lower when ads looked AI-made, and conversions did not differ significantly [P](https://www.columbia.edu/~on2110/Papers/AI_in_disguise.pdf). An Instagram test got 0.98% CTR for the best-selected AI images against 0.65% for human ones, but 3.38% against 3.24% 18 months later [P](https://www.eurekalert.org/news-releases/1141025). Neither covers video.

## 2. Tables

### 2.1 Hosted image models

AA columns: [text-to-image](https://artificialanalysis.ai/image/leaderboard/text-to-image) / [editing](https://artificialanalysis.ai/image/leaderboard/editing) [P].

| Model | Price per image | Max references | AA | Notes |
|---|---|---|---|---|
| **Nano Banana 3** | $0.034 1K, $0.050 2K; batch −50% [P](https://aistudio.google.com/docs/pricing) | 14, of which 10 high-fidelity objects | 1214 / 1190 | Transparent output, layers (beta), ua-UA on the language list, SynthID always on [P](https://aistudio.google.com/docs/image-generation) |
| **GPT Image 2.6 Sunburst** | 1024²: $0.025 low, $0.044 medium, $0.211 max; 2.5 from $0.006 [P](https://developers.openai.com/api/docs/guides/image-generation) | 16 [P](https://developers.openai.com/api/docs/api-reference/images/createEdit) | 1265 / 1213, at the $0.211 setting | GPT Image leads Arena's text-rendering board [P](https://arena.ai/leaderboard/image/image-edit/single-image-text-rendering?rankBy=labs); input tokens cost extra |
| **FLUX 3.1 Image** Fast / Quality | $0.015 / $0.03 1K; $0.04 / $0.06 at ~4 MP [P](https://bfl.ai/pricing) | 10 (9 with a mask) | 1185, 1183 / 1162, 1168 | Pixel-locked mask |
| MAI-Image-2.7 | ≈$0.035; Flash ≈$0.010 (AA) | 5 [P](https://fal.ai/models/microsoft/mai-image-2.7/edit/llms.txt) | 1206 / 1220 | Top editor on AA; public preview [S] |
| Seedream 5.5 | $0.02 1K, $0.04 2K, +$0.008 per reference [P](https://docs.dev.runwayml.com/guides/pricing/) | 10 [S] | 1134 / 1155 | Transparent layers [S] |
| Muse Image 2 | $0.01 [P](https://dev.meta.ai/docs/pricing-rate-limits) | 10 [S] | 1186 / 1161 | Cheapest strong model; Meta policy applies |

### 2.2 Open-weight image models

| Model | Licence and SaaS use | Size, steps, VRAM | Editing (AA) |
|---|---|---|---|
| H3-Image | **No.** Excludes EU/UK/KR/US; hosted services need written authorisation; no military use [P](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE) | 33B, 6 steps | 16 refs (1130, best open) |
| Qwen-Image-2.1 | **No.** Non-commercial [P](https://huggingface.co/Qwen/Qwen-Image-2.1/blob/main/LICENSE) | 7B, 40 steps | 10 refs (1084) |
| FLUX 3 Image Klein | **Paid licence** for production; no military use [P](https://huggingface.co/black-forest-labs/flux-3-image-klein/blob/main/LICENSE.md) | 5.6B, 16 steps, 25–31 GB peak | 10 refs (1063) |
| Ideogram 4.6 Dev | Revenue under $1M; hosting needs an agreement [P](https://huggingface.co/ideogram-ai/ideogram-4.6-dev-fp8) | 9.3B, fits 24 GB | Not checked |
| **Qwen-Image-Edit-2511** | **Yes**, Apache 2.0 [P](https://huggingface.co/Qwen/Qwen-Image-Edit-2511) | 20B | Multi-image |
| **FireRed-Image-Edit-1.1** | **Yes**, Apache 2.0 [P](https://huggingface.co/FireRedTeam/FireRed-Image-Edit-1.1) | 20B, 30 GB, 4.5 s | Yes |
| **FLUX.2 klein 4B** | **Yes**, Apache 2.0 [P](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) | 4B, 4 steps, ~13 GB; FP8 ~8 GB [S] | Multi-reference (935); last of 15 in Photoroom's December test, 20% passed |
| Z-Image-Turbo | **Yes**, Apache 2.0 [P](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo) | 6B, 8 steps, 16 GB; FP8 on 8 GB ~15–20 s [S] | None |
| HiDream-O1-Image | **Yes**, MIT [P](https://huggingface.co/HiDream-ai/HiDream-O1-Image) | 8B | Multi-reference |
| Ming-Image-0.2-Design | **Yes**, MIT [P](https://huggingface.co/inclusionAI/Ming-Image-0.2-Design) | 6B, 12 steps; tested at 80 GB | None stated; best open text-to-image (1094) |

LoRA training exists for FLUX 3 Klein, FLUX.2, Qwen-Image and Z-Image (2.6).

### 2.3 Hosted video models

Ranks: [AA image-to-video](https://artificialanalysis.ai/video/leaderboard/image-to-video), then [Arena image-to-video](https://arena.ai/leaderboard/image-to-video), 21 December [P]. Prices include audio, except PixVerse, which I did not check.

| Model | $/second | Length, ratios | Frames, references | Ranks | Limits |
|---|---|---|---|---|---|
| **H3 Max Turbo / H3 Lite** | 0.025 at 480p, **0.04** at 768p [P](https://runware.ai/minimax-h3); fal also sells Turbo at 1080p for 0.08 [P](https://fal.ai/models/minimax/h3-max-turbo/image-to-video/llms.txt) | 5–15 s; 9:16, 1:1, 16:9 | First + last frame; 9 image references on Lite | Base H3: 13, 4 | Turbo and Lite are not ranked separately. The hosted API is global, unlike the weights [P](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/QA-about-License.md) |
| Muse Video 2 | 0.08, 720p only [P](https://dev.meta.ai/docs/pricing-rate-limits) | 4–30 s; all three | First frame only; 20 images [P](https://dev.meta.ai/docs/muse-video) | 4, 1 | Barred for users in Crimea, Donetsk, Luhansk, Illinois, Texas [P](https://dev.meta.ai/legal/geographic-use-policy) |
| Gemini Omni 1.2 Flash | 0.07 at 720p, 0.104 at 1080p [P](https://aistudio.google.com/docs/pricing) | 3–15 s; **no 1:1** | First + last; 6 images [P](https://aistudio.google.com/docs/omni) | 24, 3 | 1080p is upsampled; SynthID |
| PixVerse V7 | 0.036 / 0.071 / 0.142 at 480/720/1080p [P](https://docs.dev.runwayml.com/guides/pricing/) | Not checked | Not checked | 3, – | Terms not read |
| **Kling 4.5 Preview** | 0.066 draft, 0.246 at 1080p [P](https://runware.ai/docs/models/klingai-video-4-5-preview) | 3–45 s; all three | First + last | 1, – | Preview release |
| Kling 4.0 | 0.157 / 0.235 / 0.549 at 720p/1080p/4K [P](https://kling.ai/document-api/pricing/base/video.md) | 3–30 s [S] | 10 keyframes, 15 references [S] | 12, 5 | API contract allows commercial use and bars training on your data [P](https://kling.ai/document-api/guides/protocols/paid-service.md) |
| Seedance 2.6 | 0.255 at 720p [P](https://runware.ai/pricing), 0.622 at 1080p (AA) | 4–30 s; all three [P](https://fal.ai/models/bytedance/seedance-2.6/text-to-video/llms.txt) | First + last | 2, 2 | BytePlus excludes the US [P](https://docs.byteplus.com/docs/en/legal/docs-service-specific-terms.md) |
| FLUX 3.1 Video | 0.12 HD, 0.22 FHD [P](https://bfl.ai/pricing) | ≤20 s | 8 references [P](https://docs.bfl.ai/llms.txt) | 27, – | – |
| LTX-2.5 Fast / Pro | 0.09 / 0.12 at 720p [P](https://docs.ltx.io/pricing) | ≤20 s | Keyframes | 42–43, – | Same family as the open weights |

Veo 3.1 is AA rank 37, so skip it for new work. A vendor test through fal took 52–398 s per 10-second clip, queue included [P](https://ltx.io/blog/ai-video-model-speed-comparison): treat every video call as an async job.

### 2.4 Open-weight video models

| Model | Licence and SaaS use | Output | Hardware and time for ~5 s |
|---|---|---|---|
| **MiniMax H3** 33B; distilled **HyperFlow H3 Flash**, Pika H3 Flex | **Conditional.** No use in EU/UK/KR/US; permission above $20M revenue; show "MiniMax H3" in the UI; no military use; outputs may not improve other models [P](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE) | 768p, ≤15 s, stereo audio, first + last frame, 9 images, LoRA | Fits a 24 GB card with int8 and offload. HyperFlow, 6 steps: 4090 130–157 s, 5090 83–99 s, RTX PRO 6000 61 s, H200 36 s; with two reference images, 4090 319 s [P](https://raw.githubusercontent.com/Video-Rebirth/hyperflow-h3-flash/main/README.md) |
| **LTX-2.5** 22B | **Ask first.** Free under $10M revenue, but no product competing with Lightricks and no military use [P](https://ltx.io/model/license) | ≤20 s, audio, keyframes, LoRA | Vendor floor 32 GB [P](https://ltx.io/blog/open-video-model-vram-requirements); 4090 FP8 ~99 s [S] |
| **Wan 2.2 A14B** + LightWan2.2 | **Yes**, Apache 2.0 [P](https://huggingface.co/lightx2v/LightWan2.2-A14B) | 720p, 5 s, no audio, LoRA | Needs an RTX 50-series or other Blackwell GPU. 5090: 26.7 s at 720p, 4 steps |
| LongCat-Video 13.6B | **Yes**, MIT [P](https://huggingface.co/meituan-longcat/LongCat-Video) | 720p, 30 fps, minutes long, no audio stated | "Within minutes" |
| daVinci-MagiHuman 15B | **Yes**, Apache 2.0 [P](https://huggingface.co/GAIR/daVinci-MagiHuman) | Talking person with speech; no Ukrainian | H100: 38 s at 1080p |
| HunyuanVideo 1.5 8.3B | **Conditional.** No EU/UK/KR, no military use [P](https://huggingface.co/tencent/HunyuanVideo-1.5/blob/main/LICENSE) | 480–720p, no audio | 14 GB with offload; 4090 ≤75 s at 480p |
| MAGI-2-preview | **Yes**, Apache 2.0 [P](https://huggingface.co/sand-ai/MAGI-2-preview) | 10 s, audio, 1080×1920 | Eight H100-class GPUs |

AA ranks for image-to-video: H3 13, HyperFlow 18, Pika 21, LTX-2.5 42–43. Wan 2.2 and HunyuanVideo 1.5 are no longer listed. Wan 2.5 and later have no open weights [S].

### 2.5 Cost per usable 5-second 9:16 clip

**Reject rate.** One animated episode used 41 of 164 clips, and its makers plan about 3 generations per usable shot [P](https://invideo.io/faq/how-many-ai-video-generations-do-you-need-per-usable/) (vendor, one project). A slide deck gives 1.5–2× for simple image-to-video, 2.5× typical and 4–5× or more for complex shots, without naming its data [P](https://speakerdeck.com/watchingyourback1/aivideowatch-2026-ai-video-cost-per-usable-clip-benchmark). I found no independent per-model rate, so 3× is only a planning number.

| Route | One clip | ×2 | **×3** | ×5 |
|---|---|---|---|---|
| H3 Max Turbo or Lite, 768p | $0.20 | $0.40 | **$0.60** | $1.00 |
| Omni 1.2 Flash, 720p | $0.35 | $0.70 | **$1.05** | $1.75 |
| Muse Video 2, 720p | $0.40 | $0.80 | **$1.20** | $2.00 |
| Kling 4.5, 480p drafts + one 1080p final | – | $1.89 | **$2.22** | $2.88 |
| Kling 4.5, 1080p every time | $1.23 | $2.46 | **$3.69** | $6.15 |
| Seedance 2.6, 720p | $1.27 | $2.55 | **$3.82** | $6.37 |
| Seedance 2.6, 1080p | $3.11 | $6.22 | **$9.33** | $15.55 |
| Own HyperFlow, 4090 pod | $0.032–0.039 | $0.06–0.08 | **$0.10–0.12** | $0.16–0.19 |
| Own HyperFlow, 4090 serverless | $0.048–0.058 | $0.10–0.12 | **$0.15–0.18** | $0.24–0.29 |
| Own LightWan2.2, 5090 pod | $0.010 | $0.02 | **$0.03** | $0.05 |

Arithmetic [U]: 130 s × $0.89/h ÷ 3600 = $0.032, using RunPod prices of $0.89 (4090 pod), $1.34 (4090 serverless) and $1.39 (5090 pod) per hour [P](https://www.runpod.io/pricing). Cold starts, idle time and storage are excluded.

**Break-even against $0.20 per clip [U]:**

- 4090 pod always on: $0.89 × 730 h = $650 a month ÷ $0.20 = 3,249 clips, or **~1,080 usable**. The card can make ~18,000 a month, so capacity is not the limit.
- Same, plus an assumed $1,500 of operations: 10,749 clips, or **~3,580 usable**.
- Serverless plus $1,500: $1,500 ÷ ($0.20 − $0.048) ≈ 9,900 clips, or **~3,300 usable**.

**Hidden cost:** 720p and 768p clips need upscaling for delivery (note 10 has the ad specs). LTX Upscale to 1080p costs $0.08/s [P](https://fal.ai/ltx-vfx), or $0.40 per accepted clip.

A 15-second ad with three clips and four images (3.5 attempts each at $0.034) costs about $2.30 on H3, $3.50 with upscaling, or $7.10 on Kling draft-first [U].

### 2.6 Cut-out, compositing and LoRA tools

| Job | Tool | Licence or price |
|---|---|---|
| Cut-out | **BiRefNet**, ~3.5 GB VRAM | MIT; author confirms commercial use [P](https://github.com/ZhengPeng7/BiRefNet) |
| Cut-out | Bria RMBG 3.0 | $0.018 per image by API [P](https://runware.ai/pricing); weights non-commercial [S] |
| Outpaint, erase | FLUX Outpainting, Erase | $0.045–0.10 for the first MP; $0.03 [P](https://bfl.ai/pricing) |
| Video matte | LTX Alpha Gen | $0.10/s at 1080p [P](https://fal.ai/ltx-vfx) |
| Video matte | MatAnyone 2 | Non-commercial [P](https://github.com/pq-yang/MatAnyone2/blob/main/LICENSE.txt): avoid |
| Relight a rough video composite | LTX Compositing | $0.20/s at 720p; can change the product [P](https://runware.ai/docs/models/lightricks-ltx-compositing/guides/editing-composites) |
| Relight an image | IC-Light (SD 1.5) | Apache repository; replace its default RMBG 1.4 [P](https://github.com/lllyasviel/IC-Light) |
| Train a LoRA | ai-toolkit, musubi-tuner | MIT [P](https://github.com/ostris/ai-toolkit), Apache 2.0 [P](https://github.com/kohya-ss/musubi-tuner) |
| Train a LoRA, hosted | fal | FLUX 3 Klein $4.30 per 1,000 steps; H3 $10 per 2,000 [P](https://fal.ai/learn/tools/how-to-train-a-lora-model) |

A FLUX.2 klein 4B LoRA needs 15–40 images for a style or 50–200 pairs for an edit, about one hour on a 4090, roughly $0.50 [P](https://huggingface.co/blog/black-forest-labs/flux-2-klein-lora). For one product, fal uses 15 varied photos, at most two per surface or lighting setup.

### 2.7 Integration layer

| | **Runware** | **fal** |
|---|---|---|
| Price against vendor | Equal for Nano Banana 3, Kling 4.5 and Muse [P](https://runware.ai/pricing); within 1% for Seedance 2.6 (vendor price [S]) | Equal for Muse and Kling 4.5 [P](https://fal.ai/models/kling/v4.5-preview/image-to-video/llms.txt); ~18% more for Nano Banana 3 [P](https://fal.ai/models/google/nano-banana-3/edit/llms.txt); Seedance 2.6 ≈$0.505/s, about double, by its token formula [P](https://fal.ai/models/bytedance/seedance-2.6/image-to-video/llms.txt) |
| FLUX 3.1 mask | Yes [P](https://runware.ai/docs/models/bfl-flux-3-1-image) | Not in the endpoint [P](https://fal.ai/models/fal-ai/flux-3.1-image/edit/llms.txt) |
| Data terms | You own outputs; commercial use allowed; no training on your material [P](https://runware.ai/terms) | May develop models with usage data derived from inputs; output ownership not stated [P](https://fal.ai/legal/terms-of-service) |
| Queue | Your task UUID blocks duplicate async jobs; a full model queue rejects with `retryAfter` [P](https://runware.ai/docs/platform/task-polling) | Durable, up to 10 retries [P](https://fal.ai/docs/documentation/model-apis/inference/queue) |
| Webhooks | Unsigned; token in the URL [P](https://runware.ai/docs/models-api/webhooks.md) | Signed, up to 31 retries [P](https://fal.ai/docs/documentation/model-apis/inference/webhooks) |
| Concurrency | No fixed limit | 2 for new accounts, up to 40 self-serve [P](https://fal.ai/docs/documentation/model-apis/concurrency-limits) |
| Failed jobs | Not charged [P](https://runware.ai/docs/models-api/pricing.md) | Server errors not charged [P](https://fal.ai/pricing) |
| Uptime, self-reported | 99.89–100%, Sep–Dec [P](https://status.runware.ai/); no SLA | 100.0%, ~90 days [P](https://status.fal.ai/); no SLA |
| Path to self-hosting | Hosts Qwen-Image-Edit-2511 and FLUX.2 klein [P](https://runware.ai/docs/models/index.json); serverless GPUs | LoRA trainers; serverless GPUs |

Others: Replicate now belongs to Cloudflare [S]. WaveSpeed charges $0.05 for a 1K Nano Banana 3 image [S]. OpenRouter offers video through one endpoint, but without zero data retention [S]. Vertex suits Google-only enterprise contracts.

## 3. Recommendations

### MVP: hosted only

- **Integration:** Runware behind your own provider interface, called from your own durable queue, because it rejects work when full. Add fal as the second adapter. *Alternative:* fal first if you want its queue and signed webhooks and can accept its data clause.
- **Product image:** cut out with BiRefNet, place the product on a canvas of the target ratio, lock it with a FLUX 3.1 mask and generate the surroundings. Leave a margin for contact shadows. Then compare the locked pixels with the original, because Runware's guide promises less than Black Forest Labs' own docs. *Alternative:* generate an empty scene with Nano Banana 3 and composite in code.
- **Lifestyle images:** Nano Banana 3, with GPT Image 2.6 as challenger when the scene itself contains text.
- **Default video:** H3 Max Turbo from an approved still, 768p. For product shots, pin both first and last frame to composited stills and keep clips short. It is the best-ranked cheap family with open weights, which makes a later swap easier [U].
- **Challengers:** Muse Video 2 for b-roll with neutral goods; Kling 4.5 draft-first for hero shots.
- **Policy routing:** use Meta, OpenAI and H3 for neutral goods only. For defence-adjacent tenants, start with Kling, Google and Apache/MIT models, after written confirmation (section 5).
- **Text, logos, prices, captions:** always rendered in code.
- **Quality gate:** three candidates, then product-crop similarity and OCR edit distance, then human approval. Log every accept and reject by model and shot type; that replaces the weak 3× assumption. Use DINOv2 and SAM 2.1 rather than DINOv3 and SAM 3, because of the military clause (note 07).

### Advanced

- **Route by measured cost per accepted clip**, not by leaderboard rank.
- **Self-host image editing before video.** Start with Qwen-Image-Edit-2511 or FireRed 1.1 on a 48 GB card. FLUX.2 klein 4B fits 24 GB but is weak on products. All are Apache 2.0.
- **Rewrite prompts with an LLM first.** It raised Qwen-Image-Edit from 6.15 to 8.84 for product fidelity, by a VLM judge [P](https://arxiv.org/html/2610.20603). That is the cheapest improvement for open models.
- **Train a product LoRA only when references keep failing on a high-volume product.** I found no study comparing the two directly. A general product-fidelity LoRA (87,000 samples plus reinforcement learning) cut text error on Qwen-Image-Edit-2511 from 1.07 to 0.21, while fine-tuning alone slightly hurt identity [P](https://arxiv.org/html/2606.19103).
- **Try LTX Compositing** on rough product composites, and re-check identity afterwards.

### Research Lab

- **HyperFlow H3 Flash** on a rented 4090 or 5090, as the self-hosted twin of hosted H3. First get written answers on GPUs located in the EU or US, ads shown there, and defence-adjacent tenants.
- **LightWan2.2** as the clean-licence baseline; **LongCat-Video** for longer shots; **daVinci-MagiHuman** for presenters.
- **Fine-tuning on ads:** training on 300,000 ad clips, two-thirds of them synthetic, raised LTX-2 from 50 to 65 for product similarity and from 8 to 30 for on-product text [P](https://arxiv.org/html/2610.10047). You will not have that data early; build the evaluation set first.
- **Local RTX 4060 Ti 8 GB:** matting, OCR and embedding checks, and small quantised image models. It is too small for current video models.

## 4. Traps and myths

- **"The licence is about who I am."** For H3 it is also about where you use it. Most rented GPUs sit in the US or EU, which probably counts as excluded use [U].
- **"A Kling subscription covers commercial work."** The consumer policy of 18 December requires written consent and a Kling label [P](https://kling.ai/docs/user-policy). Use the API contract.
- **"References guarantee identity."** They help, but text on packs still fails.
- **"Price per clip is the cost."** Rejects multiply it by 2–5, and resellers can double it.
- **"One render fits all ratios."** Omni has no 1:1, and frame-based video follows the input image. Compose one still per ratio.
- **"4K output."** Check for upsampling.
- **"The leaderboard winner is best for us."** AA and Arena disagree on first place, and neither measures your products.
- **Watermarks:** Google output always carries SynthID, so plan for AI labels.

## 5. Could not verify

- Any Ukrainian text-rendering benchmark, or Nano Banana 3's product pass rate.
- Quality of H3 Max Turbo and H3 Lite; neither appears separately on the boards I read.
- Whether ads made with H3 weights may be shown in excluded territories; MiniMax's Q&A does not say.
- Whether this SaaS "competes with Lightricks"; I think it probably does [U].
- BytePlus prices, Ukraine availability and usage policy: the pages returned navigation only. A snippet of its generative AI policy bars military operations and weapons development [S].
- Whether weapons-related goods are allowed on Google, Kling, Runware or fal. The policies I read have no explicit clause ([Google](https://policies.google.com/terms/generative-ai/use-policy), [fal](https://fal.ai/legal/acceptable-use-policy)) [P]. That is not permission; ask in writing.
- Whether Runware and fal accept Ukrainian companies and cards. Google lists Ukraine [P](https://aistudio.google.com/docs/available-regions); OpenAI lists it "with certain exceptions" [P](https://developers.openai.com/api/docs/supported-countries).
- fal's real Seedance bill; I only applied its formula.
- LTX-2.5 speed on H100 or RTX PRO 6000.
- Effects of AI video ads on conversions or ROAS.

## 6. Sources

Claims are linked inline or in the same table row. Dates shown on key pages:

- **Leaderboards:** AA (undated, includes December models); Arena video, 21 Dec 2026.
- **Fidelity:** Photoroom, Jul and 1 Dec 2026 (sells editing tools); AdSpark-Bench, 7 Oct 2026; CommerceGen-Bench, 14 Oct 2026; ProductConsistency, 17 Jun 2026; video judges, 8 Dec 2026; Wonderslide, 1 Oct 2026 (vendor).
- **Ads evidence:** "AI in disguise" working paper, 14 Jan 2025; EurekAlert, 21 Aug 2026.
- **Policies:** OpenAI, 17 Dec 2026; Meta usage, 16 Dec, and geography, 17 Dec 2026; Kling API agreement, 21 Apr 2026; Runware terms, 2 Dec 2026; fal terms, 8 Sep 2026; Google, 17 Dec 2024.
- **Costs:** RunPod, 15 Dec 2026; invideo, 27 Jul 2026; AIVideoWatch, 3 Dec 2026; fal LTX VFX, 8 Dec 2026; fal trainers, 23 Nov 2026; FLUX.2 LoRA guide, 4 Jun 2026.
