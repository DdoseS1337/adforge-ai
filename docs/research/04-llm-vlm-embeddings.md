# 04 — LLMs, vision/video-language models and embeddings

*Checked 2026-12-28. **[P]** = primary page or paper I opened; **[S]** = secondary source; **[U]** = unverified, inferred or my own arithmetic. Most pages were read through a summarising fetch tool, so re-read prices and licence text before you commit. Prices are USD per 1M tokens, input / output, unless stated. "8 GB" = RTX 4060 Ti 8 GB. A Claude model wrote this note: where it compares Claude with rivals, trust the cited data over its judgement.*

## 1. Key findings that change architecture decisions

1. **Accuracy is the constraint, not token cost.** A full structured analysis of a 30-second ad costs about $0.001–0.03 in batch mode on everything but the flagship models (§2.4) [U]. A mid-tier model handles 10,000 ads a month for roughly $160–280 [U]. Default to the better model and keep the cheapest ones for bulk competitor ads.
2. **You need two input routes.** Of the general-model vendors I checked, only Google, Meta and Alibaba accept video with its sound directly. Claude takes text and images [[P]](https://platform.claude.com/docs/en/models/overview). OpenAI's main models take text and images; `gpt-6.3-astra` adds audio and inspects video through a tool [[P]](https://developers.openai.com/api/docs/models/gpt-6.3-astra). Design the extractor contract for both native video and keyframes plus transcript.
3. **Do not ask a language model for cuts, counts or exact times.** Models can roughly locate an event: Gemini 3 Flash overlapped the true span by 47–68% in three tests [[P]](https://arxiv.org/html/2611.26409). On edit points in longer footage, the best model managed 11% and the open models 0% [[P]](https://arxiv.org/html/2605.03276). Gemini samples one frame per second by default and warns that fast action can lose detail [[P]](https://aistudio.google.com/docs/video-understanding). Measure these values with a shot detector and word-level transcript timings, then give them to the model as facts.
4. **Models describe ads better than they explain them.** On 3,961 e-commerce ads the strict score was 0.535 for human experts, 0.350 for Gemini 3 Flash and 0.278 for GPT-5.2. Even the strongest models rarely passed 0.200 on marketing logic and consumer insight [[P]](https://arxiv.org/html/2602.08355). Store observable facts as data and "why it works" as a hypothesis for a person to judge.
5. **No input route wins everywhere.** Across 78 model–question pairs, extracted text was best in 16, native video in 15 and frames plus audio in 14; combining text and video rarely beat the better single route. In the same study 59% of prevalence estimates were more than 10 points off the human figure [[P]](https://arxiv.org/html/2611.05181v1). Choose the route per field, and check any "40% of competitors open with a question" chart against human labels.
6. **Decision models make tagging cheap and give you a routing signal.** `gemini-decision-2` accepts video and audio, answers up to 1,000 independent closed questions per request with probabilities, and costs $0.10 per 1M input tokens with no output charge [[P]](https://aistudio.google.com/docs/models/gemini-decision-2). It is two weeks old, runs on a `v1beta` endpoint, and its docs state neither languages nor frame sampling [[P]](https://aistudio.google.com/docs/decisions). Pilot it, but keep a fallback.
7. **JSON Schema support differs, and valid does not mean correct.** Gemini [[P]](https://aistudio.google.com/docs/structured-output), Claude [[P]](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), OpenAI [[P]](https://developers.openai.com/api/docs/models/gpt-6-luna) and Meta [[P]](https://dev.meta.ai/docs/structured-output) support schemas. Alibaba's Qwen drops to plain JSON mode when the input contains images, video or audio [[P]](https://www.alibabacloud.com/help/en/model-studio/qwen-structured-output). Gemini and Claude do not enforce string lengths. Validate in code, and require evidence (time and quote) for every claim.
8. **Model IDs die quickly, and some change under you.** GPT-5, Gemini 2.5 Flash and Claude Sonnet 4.5 each lasted about 14–18 months [U, from dates on the pages below]. `gemini-4-argon` lasted 63 days, and Google automatically routes several retired IDs to other models [[P]](https://aistudio.google.com/docs/deprecations). OpenAI gave `gpt-4o` and `gpt-4.1` three months' notice, although the same page promises at least six [[P]](https://developers.openai.com/api/docs/deprecations). Anthropic promises at least 60 days [[P]](https://platform.claude.com/docs/en/about-claude/model-deprecations). You need a gateway, the served version stored with every result, and a golden set that can requalify a replacement in a day.
9. **Self-hosting the analysis model saves little.** At 100,000 ads a month it saves at most about $380 (§2.2) [U]. Quality also drops: the best open model I found for a 24 GB card scored 58.6, against 76.1 for Gemini 3.8 Flash [[P]](https://starzero.ai/video-understanding-leaderboard/). Do it for privacy, fine-tuning or learning.
10. **Embeddings are the model to self-host first.** Good ones fit your 8 GB card [U], and your vectors and similarity thresholds stay stable. Hosted spaces change: moving from `gemini-embedding-001` to `gemini-embedding-2` means re-embedding everything [[P]](https://aistudio.google.com/docs/embeddings). The catch is that search needs the model online. Without an always-on GPU worker, use the hosted option at about $14 per 10,000 ads [U].
11. **Fine-tuning on ads works, so your labels are the asset.** Reinforcement learning raised Qwen3-VL-8B from 0.153 to 0.320 on the benchmark in point 4, close to Gemini 3 Flash [[P]](https://arxiv.org/html/2602.08355). Save human corrections in a training-ready format from day one.
12. **For Ukrainian writing, Claude Opus 5.5 and Gemini 3.8 Flash lead the most current benchmark I could read**, with ratings of 1882 and 1869 [[P]](https://raw.githubusercontent.com/grayodesa/ukrqualbench/main/README.md). It is one community project scored by a model, and it does not test marketing copy. Decide with a blind test by native speakers.

## 2. Tables

### 2.1 Hosted models

*Score* is StarZero's video-understanding leaderboard, 0–100 with a 95% interval, updated 8 December 2026 [[P]](https://starzero.ai/video-understanding-leaderboard/). *$/h* is its cost to describe one hour of video at each model's best thinking level. It is the widest comparison I found, with limits: the publisher sells AI video editing, the footage is private and not ads, models saw about one frame per second, and use of sound is not stated.

| Model ID | Price | Video + sound | JSON Schema | Score | $/h |
|---|---|---|---|---|---|
| `gemini-4-neon` | $3 / $15 | Yes | Yes | 92.6 ±2.1 | 22 |
| `gemini-4-hydrogen` | $1.50 / $7.50 | Yes | Yes | 83.8 ±2.0 | 16 |
| `gemini-4-carbon` | $4 / $20 | Yes | Yes | 77.9 ±5.8 | 9.13 |
| `gemini-3.8-flash` | $0.75 / $3.75; **double from 1 Jan 2027** | Yes | Yes | 76.1 ±6.9 | 3.31, before the rise |
| `gemini-helium` (18 Dec 2026) | $1.50 / $7.50 | Yes | Yes | — | — |
| `gemini-3.5-flash-lite` | $0.30 / $2.50 | Yes | Yes | 45.1 ±4.2 | 1.23 |
| `gemini-decision-2` | $0.10 / none | Yes | Closed questions only | — | — |
| `muse-ember-1.1` | $0.07 / $0.35 | Yes | Yes | 74.5 ±3.8 | 1.26 |
| `claude-fable-5-2` | $8 / $40 | Images | Yes | 85.6 ±4.3 | 83 |
| `claude-opus-5-6`, `-5-5` | $4 / $20 | Images | Yes | 85.4 ±5.6 (5.5) | 207 |
| `claude-sonnet-5-6` | $2 / $10 | Images | Yes | 64.7 ±3.6 (5.5) | 20 |
| `claude-haiku-5-5` | $0.10 / $0.50 up to 100k-token prompts, then 5× | Images | Yes | 51.7 ±1.9 | 1.24 |
| `gpt-6.3-astra` | $8 / $40 | Audio; video via tool | Yes | 79.8 ±3.5 (6.2) | 55 |
| `gpt-6.2-sol` | $2 / $10 | Images | Yes | 64.5 ±3.6 | 14 |
| `gpt-6.1-terra` | $1 / $5 | Images | Yes | 70.2 ±3.6 | 8.27 |
| `gpt-6-luna` | $0.10 / $0.50 | Images | Yes | 43.6 ±6.7 | 0.75 |
| `qwen3.8-omni-flash` | $0.15 / $0.47 | Yes | No | 37.9 ±6.2 | 0.81 |
| `qwen3.8-flash` | $0.15 / $0.47 | Video only | Not with media | 61.1 ±9.8 | 1.34 |
| `deepseek-flash` | $0.15 / $0.60, double at peak | Images | JSON mode | 39.9 ±11.4 | 1.95 |
| TwelveLabs Pegasus 1.6 | $1.75 per video-hour + $7.50 output | Yes | Not checked | 35.3 ±3.6 | 3.36 |

Prices [P]: [Google](https://aistudio.google.com/docs/pricing), [Meta](https://dev.meta.ai/docs/pricing-rate-limits), [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing), [OpenAI](https://developers.openai.com/api/docs/pricing), [Alibaba](https://www.alibabacloud.com/help/en/model-studio/model-pricing), [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing), [TwelveLabs](https://www.twelvelabs.io/pricing). Context is about 1M tokens for the Gemini, Muse, Claude, GPT, Qwen and DeepSeek rows, and 262k for Decision 2. Batch halves the price at Google, OpenAI and Anthropic. I found no batch option at Meta, and Alibaba offers it only in Beijing [[P]](https://www.alibabacloud.com/help/en/model-studio/qwen3-8-omni-flash). Cached input costs 2.5–10% of the normal rate at Google, OpenAI and Anthropic. Grok's model page documents no video input [[P]](https://docs.grok.com/docs/models).

**Dedicated video APIs.** I checked only TwelveLabs. Its analysis model, Pegasus, is poor value on this leaderboard. Its embedding model, Marengo, is worth testing (§2.3).

**Data handling**

- **Google:** paid content is not used to improve products; free-tier content is, and people may read it. Apps for users in the EEA, Switzerland or the UK must use the paid service [[P]](https://aistudio.google.com/docs/terms). Guaranteed zero retention needs Vertex AI [[P]](https://aistudio.google.com/docs/zdr). Ukraine is supported [[P]](https://aistudio.google.com/docs/available-regions).
- **OpenAI:** no training by default; logs kept up to 30 days. Zero retention needs approval and excludes Batch and Files [[P]](https://developers.openai.com/api/docs/guides/your-data).
- **Anthropic:** Opus 5.6 and Fable 5.x require 30-day retention unless your organisation qualifies for an exemption. Batch is outside zero retention for every model [[P]](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention).
- **Meta:** standard API content is not used for training [[P]](https://dev.meta.ai/docs/pricing-rate-limits). I could not confirm availability in Ukraine or the EU, or retention terms.
- **Alibaba:** says it never trains on your data, but keeps prompts and responses by default [[P]](https://www.alibabacloud.com/help/en/model-studio/privacy-notice).

### 2.2 Open-weight vision and omni models

| Model | Licence | Input | Card | Evidence |
|---|---|---|---|---|
| Muse Glimmer 1.5 30B (Dec 2026) | Apache-2.0 | Image, video | 4-bit on 24–32 GB | StarZero 58.6 for v1.0. Own card: 66.0 on Video-MME-v2 [[P]](https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B), not comparable with §2.5 |
| Qwen4-35B-A3B (Dec 2026) | Apache-2.0 [[P]](https://huggingface.co/Qwen/Qwen4-35B-A3B) | Image, video | FP8 is 60.2 GB [[P]](https://dev.to/fastgpu/we-timed-vllm-on-5-rented-cloud-gpus-95-runs-where-the-kv-cache-cliff-breaks-consumer-cards-2359), so 80–96 GB; for 4-bit, sources say anything from 24 to 53 GB [[S]](https://www.madebyagents.com/models/qwen4-35b-a3b) | StarZero 51.7 |
| Qwen3.8-27B | Apache-2.0 [[P]](https://huggingface.co/Qwen/Qwen3.8-27B) | Image, video | 4-bit on 24 GB, FP8 on 48 GB [U] | StarZero 52.1 |
| WeMM-Video 4B / 9B / 35B-A3B (Nov 2026) | Apache-2.0 | Image, video, **audio** | 4B is 10.5 GiB [[P]](https://huggingface.co/tencent/WeMM-Video-4B) and 9B 19.5 GiB [[P]](https://huggingface.co/tencent/WeMM-Video-9B) unquantised; quantised, they suit 8 and 24 GB [U] | Own paper, Video-MME with audio: 9B 85.1, Gemini 3 Flash 88.6 [[P]](https://arxiv.org/html/2611.26409). **Chinese and English only**; needs patched vLLM or SGLang |
| MiniCPM-o 4.5 9B | Apache-2.0 | Image, video, **audio** | 19 GB; 4-bit 11 GB [[P]](https://huggingface.co/openbmb/MiniCPM-o-4_5) | 69.2 in the WeMM test |
| Gemma 4 26B-A4B | Apache-2.0 [[P]](https://huggingface.co/google/gemma-4-26B-A4B-it) | Image, video as frames | 4-bit on 24 GB [U] | StarZero 35.3, but best open model on Ukrainian text (1491) |

**What fits.** 8 GB: 2B–4B models in 4-bit, for prototypes only. 24 GB: 27–30B in 4-bit or 9B in FP8. 48 GB: 27B in FP8, possibly Qwen4-35B in 4-bit. 96 GB: Qwen4-35B in FP8 with long context. [U]

**Break-even** [U]. One ad is about 20k input and 2k output tokens. A 24 GB card running an 8B model holds only 3–4 such requests at once, so assume 8–10 seconds per ad. An RTX 4090 rents for $0.17/h on a marketplace [[P]](https://dev.to/fastgpu/we-timed-vllm-on-5-rented-cloud-gpus-95-runs-where-the-kv-cache-cliff-breaks-consumer-cards-2359) to $0.89/h at RunPod [[P]](https://www.runpod.io/pricing).

- Rented by the job: 9 s × $0.17–0.89 ÷ 3,600 ≈ $0.0004–0.0022 per ad. Hosted small models cost $0.0013–0.0042 in batch. The gap is under $40 a month at 10,000 ads and at most about $380 at 100,000. It can also be negative.
- Rented all month ($124–650): break-even against Flash-Lite in batch is about 30,000–156,000 ads.
- Neither figure counts your time or the lower quality.

### 2.3 Embeddings

| Model | Price or size | Dimensions | Covers | Ukrainian | Notes |
|---|---|---|---|---|---|
| `gemini-embedding-2` [[P]](https://aistudio.google.com/docs/embeddings) | Text $0.20; image $0.00012; video $0.00079 per frame | 128–3072 | Text, image, audio, video ≤120 s | "100+ languages" | Ignores the soundtrack of video files |
| Marengo 3.5 [[P]](https://docs.twelvelabs.io/v1.3/docs/concepts/models/marengo/marengo-3-5) | Video $0.26, audio $0.065, image $0.08 | 128–512 | Text, image, audio, video ≥4 s | Listed | Tokens per second not published |
| `voyage-multimodal-3.5` [[P]](https://docs.voyageai.com/docs/pricing) | Text $0.12; ≈$0.0006 per 720×1280 frame | Not checked | Text, image, video frames | Not checked | — |
| Cohere Embed 5 [[P]](https://cohere.com/blog/embed-5) | Text $0.08–0.12; images $0.40 | 256–2048 | Text, image | "100+ languages" | No video |
| **Qwen3-VL-Embedding-2B** [[P]](https://huggingface.co/Qwen/Qwen3-VL-Embedding-2B) | ≈5 GB [U] | 64–2048 | Text, image, video | "30+ languages" | Apache-2.0; MMEB-V2 image 75.0, video 61.9; matching reranker |
| EmbeddingGemma 2, 740M [[P]](https://gemma.ai/models/embeddinggemma/model-card-v2/) | ≈1.5 GB [U] | 128–768 | Text, image, audio, video | "100+ languages" | Apache-2.0; MMEB-V2 image 57.3, video 50.7 |
| WeMM-Embedding-Omni, 0.9B–35B [[P]](https://raw.githubusercontent.com/Tencent/WeMM-Embedding/main/README.md) | 3B ≈6 GB [U] | 1024–4096 | All, including video with sound | Not listed | Apache-2.0 code; needs patched vLLM |
| Clipstral 1.24B [[P]](https://huggingface.co/mistralai/mistral-multimodal-embed-1B) | ≈2.5 GB [U] | 1024 | Text, image, 16-frame video | Not stated | Apache-2.0; text-heavy images out of scope |

All except Voyage and Clipstral are documented as supporting shortened (Matryoshka) vectors. **Avoid DINOv3** for defence-adjacent tenants: its licence bars end uses "related to military or warfare purposes" [[P]](https://ai.meta.com/resources/models-and-libraries/dinov3-license). **Avoid Jina v5-omni** without a paid licence: CC BY-NC 4.0 [[P]](https://huggingface.co/jinaai/jina-embeddings-v5-omni-small). SigLIP 2 [[P]](https://huggingface.co/google/siglip2-so400m-patch14-384) and PE-Core [[P]](https://huggingface.co/facebook/PE-Core-L14-336) are Apache-2.0 image encoders. For Ukrainian text, a UNLP 2026 document-QA system built on Qwen3-Embedding-8B raised top-1 recall from 0.70 to 0.79 by adding a reranker [[P]](https://arxiv.org/abs/2605.10296).

**Stacks for search, deduplication and clustering**

- **Self-hosted (default if a GPU worker is always on):** Qwen3-VL-Embedding-2B plus Qwen3-VL-Reranker-2B, with BGE-M3 kept for transcripts, as named vectors in Qdrant. First compare its recall with the hosted model on about 100 real Ukrainian queries.
- **Hosted:** `gemini-embedding-2` at 768 dimensions on keyframes as images, plus transcript and on-screen text. Twelve frames cost $0.0014 per ad [U].
- **Both:** catch duplicates with perceptual hashes before embeddings, and cluster text descriptions rather than pixels (evidence in note 07).

### 2.4 Cost of one 30-second 9:16 ad

Assumptions [U]: 720×1280, 2,000 tokens of prompt and schema, 2,000 output tokens including thinking. Keyframe route: 12 frames plus a 400-token transcript.

- **Gemini:** 280 tokens per frame at high resolution (70 by default) and 25 per second of audio [[P]](https://aistudio.google.com/docs/media-resolution). Another Google page says 66/258 and 32 [[P]](https://aistudio.google.com/docs/video-understanding); the total moves by under 5%.
- **Claude:** ⌈720/28⌉ × ⌈1280/28⌉ = 1,196 per frame [[P]](https://platform.claude.com/docs/en/build-with-claude/vision).
- **OpenAI:** ⌈720/32⌉ × ⌈1280/32⌉ × 1.2 = 1,104 per frame [[P]](https://developers.openai.com/api/docs/guides/images-vision). The 1.2 is documented for `gpt-6-astra` and older models; I assumed it for the rest.

Worked example, `gemini-3.8-flash` at 2027 prices: 30 × 280 + 30 × 25 + 2,000 = 11,150 input tokens. Then 11,150 × $1.50/1M + 2,000 × $7.50/1M = $0.0317.

| Option | Input tokens | Standard | Batch | 1k / 10k / 100k ads, batch | StarZero-implied, standard |
|---|---|---|---|---|---|
| `gemini-decision-2`, ~100 tags | 9k–41k | $0.001–0.004 | None | $1–4 / $9–41 / $90–410 † | — |
| `claude-haiku-5-5`, 12 frames | 16,752 | $0.0027 | $0.0013 | $1 / $13 / $134 | $0.010 |
| `gpt-6-luna`, 12 frames | 15,648 | $0.0026 | $0.0013 | $1 / $13 / $128 | $0.006 |
| `muse-ember-1.1`, native | ~44k, a guess | $0.004 | None found | $4 / $38 / $378 † | $0.011 |
| `qwen3.8-omni-flash`, 2 fps | ~21,400 | $0.0042 | Beijing only | $4 / $42 / $415 † | $0.007 |
| `gemini-3.5-flash-lite`, 1 fps | 11,150 | $0.0083 | $0.0042 | $4 / $42 / $417 | $0.010 |
| Same, 4 fps | 36,350 | $0.0159 | $0.0080 | $8 / $80 / $795 | — |
| `gpt-6.1-terra`, 12 frames | 15,648 | $0.0256 | $0.0128 | $13 / $128 / $1,282 | $0.069 |
| `gemini-3.8-flash` (2027), `-helium`, `-4-hydrogen`, 1 fps | 11,150 | $0.0317 | $0.0159 | $16 / $159 / $1,586 | $0.055 (Flash, 2027) |
| `claude-sonnet-5-6`, 12 frames | 16,752 | $0.0535 | $0.0268 | $27 / $268 / $2,675 | $0.17 (5.5) |
| `gemini-4-neon`, 1 fps | 11,150 | $0.0635 | $0.0317 | $32 / $317 / $3,173 | $0.18 |
| `claude-opus-5-6`, 12 frames | 16,752 | $0.107 | $0.0535 | $54 / $535 / $5,350 | $1.73 (5.5) |
| `gpt-6.3-astra`, 12 frames | 15,648 | $0.205 | $0.103 | $103 / $1,026 / $10,259 | $0.46 (6.2) |
| Pegasus 1.6 | — | $0.030 | — | $30 / $296 / $2,958 † | $0.028 |

† Standard price. Keyframe routes also need a transcript: about $0.0015 per ad at Meta's $0.18 per audio-hour [[P]](https://dev.meta.ai/docs/pricing-rate-limits), or free on your own GPU. The last column is StarZero's hourly cost ÷ 120. It is up to 16× my estimate, probably because those runs used each model's best thinking level and thinking is billed as output [U]. Cap the thinking level and meter real usage.

On `gemini-3.8-flash` in batch at 2027 prices, a 60-second ad costs about $0.023 and a static image (1,120 tokens) about $0.010 [U].

### 2.5 How well models understand ads

| Test | Result |
|---|---|
| E-VAds, 3,961 Taobao ads | Adding a transcript helped every model tested; transcript alone was far worse than video [[P]](https://arxiv.org/html/2602.08355) |
| AdsQA: emotion, theme, persuasion | o1 33.1% strict; an agent that checks its evidence 38.1%. Removing exact-text search (prices, disclaimers) hurt [[P]](https://arxiv.org/html/2602.07625) |
| AdShot, 823 ads cut from 30 s to 15 s | Best F1 0.676 against 0.503 for random; 6 of 15 open models did worse than random; removing sound hurt [[P]](https://arxiv.org/html/2610.33377) |
| Video-MME-v2, general video | Humans 90.7, Gemini 3 Pro 49.4; thinking does not reliably help [[P]](https://video-mme-v2.netlify.app/) |
| GlotOCR, rendered text (not ad overlays) | Its Acc@5 score, Cyrillic / Latin: Gemini 3.1 Flash-Lite 88.8 / 95.3, Qwen3-VL-8B 79.0 / 89.5, GPT-4.1 69.8 / 83.2 [[P]](https://arxiv.org/html/2604.12978) |
| Handwritten cards in old Ukrainian | Character errors: Claude Opus 4.7 2.5%, local Qwen3.6 14.6% [[P]](https://aclanthology.org/2026.unlp-1.7.pdf) |
| UkrQualBench, general Ukrainian writing, November 2026 | Opus 5.5 1882, Gemini 3.8 Flash 1869, GPT-6 Astra 1707, Gemini 3.1 Flash-Lite 1696, Sonnet 5.5 1638, Haiku 5.5 1505, Gemma 4 26B 1491, Muse Glimmer 30B 1418 [[P]](https://raw.githubusercontent.com/grayodesa/ukrqualbench/main/README.md) |

So read overlays at high resolution and cross-check them with a dedicated OCR engine (note 07).

## 3. Recommendations per tier

### MVP (1k–10k ads a month)

| Job | Choice | Why | Alternatives |
|---|---|---|---|
| Cuts, pace, timings | FFmpeg, shot detector, word-level transcript | Models fail here; code is repeatable | Note 07 |
| Main extractor | `gemini-3.8-flash`: native video, high resolution, static mode at 1–4 fps, JSON Schema, batch | One call sees and hears. It scores 76.1 against 45.1 for Flash-Lite, for about $120 more per 10,000 ads [U] | `gemini-helium` and `gemini-4-hydrogen`, the same price from January; `muse-ember-1.1`, the best score per dollar, once terms are confirmed |
| Closed tags | Pilot `gemini-decision-2` beside the extractor | Probabilities show which ads need a second look | Enum fields in the extractor schema |
| Escalation, 5–10% of ads | `gemini-4-neon` | Highest score | `claude-opus-5-5` on 30 keyframes: another family should fail differently [U] |
| Hypotheses, scripts, storyboards | Write with both `claude-opus-5-5` and `gemini-3.8-flash`; people choose | Level on Ukrainian; two families add variety [U], and the choices become routing data | `claude-opus-5-6` if 30-day retention is acceptable; no Ukrainian score yet |
| Embeddings | Self-hosted stack (§2.3) | Stable vectors; data stays with you | `gemini-embedding-2` if no GPU worker is always on |

**Cascade.** (1) Measure in code. (2) Tag with probabilities. (3) Extract open fields. (4) Escalate if a tag is uncertain, tags and extractor disagree, schema repair fails, or the ad spent a lot. (5) Send remaining disagreements to a person. Expect roughly $200–400 per 10,000 ads [U]. One study supports this design: decision models' confident answers were more accurate, though most rarely chose "no answer" (Gemini Decision 1 was the exception) [[P]](https://arxiv.org/abs/2611.22949). Tune thresholds on labelled ads and again for every model version.

**Concentration risk.** Extractor, tags and escalation all sit on Google here. Keep a keyframe route on `claude-haiku-5-5` or `gpt-6-luna` working and run it on a small sample, so a price rise or retirement becomes a configuration change.

**Before choosing a model,** have two people code 200–300 ads, then run the extractor alternatives against that set.

**Judges.** One judgement (3,000 tokens in, 300 out) costs about $0.0003 on Decision 2, $0.00045 on Haiku 5.5 or Luna, $0.009 on Sonnet 5.6 and $0.018 on Opus 5.6 [U]. In a study of five judges, formatting was the largest bias, and a cheap judge matched one 15 times dearer (71.0% against 69.5% agreement) [[P]](https://arxiv.org/html/2604.23178v2). A study of four open families found judges favour their own family by 3.4–8.4 points and reverse 55.4% of verdicts when the order is swapped [[P]](https://arxiv.org/abs/2609.17857). So strip formatting, swap the order, use a judge from a family that did not write the text, start cheap, and report agreement with people. Calibration steps are in note 08.

### Advanced

- **Route per field** from golden-set results: text for claims and offers, video for setting and action, sound for music.
- **Bulk tier at 100k+ ads:** Flash-Lite or Muse Ember for competitor ads, but only on fields where the golden set shows an acceptable gap.
- **Private route** for tenants who cannot use external APIs: Muse Glimmer 1.5 in 4-bit on a 24–32 GB card, with frames plus Whisper transcript. Its card says not all languages were evaluated, so test Ukrainian first. Alternatives: Qwen4-35B on 96 GB; WeMM-Video-9B if sound matters and it survives a Ukrainian test.
- **Fine-tuned reranker** trained on which references users pick.

### Research Lab

- **Ad-tuned small model:** LoRA, then reinforcement learning, on Qwen3-VL-8B with your labels. Success means beating `gemini-3.8-flash` on your golden set. Twenty hours on a 48 GB L40S costs about $22 [U]. OpenAI closed self-serve fine-tuning on 15 December 2026 [[P]](https://developers.openai.com/api/docs/deprecations), another reason to tune open weights.
- **Ukrainian ad benchmark:** overlay text plus native-speaker copy preferences. I found none, so it is also strong portfolio material.
- **Calibration study** of decision models on Ukrainian ads.
- **Embedding bake-off** on Ukrainian queries: WeMM-Embedding-Omni and EmbeddingGemma 2 against the default.
- **Distillation:** check terms first. Google bars using its service "to develop models that compete with the Services" [[P]](https://aistudio.google.com/docs/terms).

## 4. Traps and myths

- **"85% on Video-MME means it understands ads."** See §2.5. Scores also differ by source: Gemini 3 Flash gets 42.5 on Video-MME-v2's own scale [[P]](https://video-mme-v2.netlify.app/) and 63.2 in a rival's paper [[P]](https://arxiv.org/html/2611.26409).
- **"One frame per second is enough."** Fast ads change shots between samples. Raise `fps` (up to 24) for the first three seconds.
- **"Embed the whole video with Gemini."** Thirty frames × $0.00079 = $0.024, more than analysing the ad in batch, and the sound is ignored.
- **"Open weights are free to use."** See DINOv3 and Jina. Kimi K3 [[S]](https://www.unite.ai/moonshot-opens-kimi-k3-weights-under-a-revenue-tiered-license/) and Muse Spark Open [[S]](https://www.digitalapplied.com/blog/meta-muse-spark-open-open-weights-licence-hardware) need a separate agreement if you resell the model as a service above $20M revenue.
- **"The free tier is fine for tests."** Never send tenant data there (§2.1).
- **"Batch is always the right default."** It breaks zero-retention promises at OpenAI and Anthropic.
- **"A specialised video API beats general models."** Pegasus 1.6 scored 35.3; Muse Ember scored 74.5 for less. Marengo's lead over Google's embedder is small and self-reported: 70.6 to 69.3 on video [[P]](https://www.twelvelabs.io/blog/marengo-3.5).
- **"Defaults are fine."** Muse Ember reasons at `max` [[P]](https://dev.meta.ai/docs/muse-ember) and Helium at `high` [[P]](https://aistudio.google.com/docs/whats-new-gemini-helium) unless told otherwise.
- **"Token prices compare directly."** A Ukrainian word takes about 2.96 tokens on Claude, 2.38 on GPT and 2.26 on Gemini [[P]](https://raw.githubusercontent.com/grayodesa/ukrqualbench/main/README.md).
- **"A high model score predicts clicks."** I found no evidence for this.

## 5. Could not verify

- Meta API: availability in Ukraine or the EU, retention terms, tokens per video frame.
- Decision 2: supported languages, frame sampling. DataCamp says zero retention covers text input only [[S]](https://www.datacamp.com/blog/gemini-decision-2).
- Independent video scores for Helium, Opus 5.6, Sonnet 5.6, GPT-6.3 Astra and Muse Glimmer 1.5, and Ukrainian scores for these and for Gemini 4.
- Any benchmark of Ukrainian marketing copy, Ukrainian on-screen ad text, or humour in ads.
- Which judge produced the UkrQualBench ratings. Its default is a Gemini model, so a bias toward Gemini is possible.
- Ukrainian retrieval quality of every multimodal embedder listed.
- Memory for Qwen4-35B-A3B in 4-bit (§2.2).
- How long Google keeps abuse-monitoring logs.
- **Not researched:** each provider's usage policy on military or weapons content. Check it before onboarding defence-adjacent tenants.

## 6. Sources

Inline links are the full list. The ones that carry the decisions:

- **Ad understanding:** [E-VAds](https://arxiv.org/html/2602.08355), [input routes study](https://arxiv.org/html/2611.05181v1), [VEBench](https://arxiv.org/html/2605.03276), [StarZero](https://starzero.ai/video-understanding-leaderboard/)
- **Prices and lifecycle:** [Google pricing](https://aistudio.google.com/docs/pricing) and [deprecations](https://aistudio.google.com/docs/deprecations), [OpenAI deprecations](https://developers.openai.com/api/docs/deprecations), [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- **Self-hosting:** [FastGPU vLLM timings](https://dev.to/fastgpu/we-timed-vllm-on-5-rented-cloud-gpus-95-runs-where-the-kv-cache-cliff-breaks-consumer-cards-2359) (a price-comparison site with affiliate links), [RunPod](https://www.runpod.io/pricing)
- **Ukrainian:** [UkrQualBench](https://github.com/grayodesa/ukrqualbench), [UNLP 2026 retrieval](https://arxiv.org/abs/2605.10296)
- **Judges:** [Judging the Judges](https://arxiv.org/html/2604.23178v2), [Who Judges Matters](https://arxiv.org/abs/2609.17857), [decision models study](https://arxiv.org/abs/2611.22949)
