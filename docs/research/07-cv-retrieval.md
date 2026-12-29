# 07 — Computer vision, OCR, dedup, clustering, vector and graph storage

*Checked 2026-12-28. **[P]** = primary page or paper I opened; **[S]** = secondary; **[U]** = unverified or my own inference/arithmetic. Most pages were read through a summarising fetch tool, so re-read licence wording before relying on it legally. "8 GB" = RTX 4060 Ti 8 GB. Not legal advice.*

## 1. Key findings

1. **Licences narrow the model list more than accuracy does.** RF-DETR Nano–Large reaches 48.4–56.5 COCO AP under Apache-2.0 [[P]](https://github.com/roboflow/rf-detr). Ultralytics says SaaS that uses YOLO "behind the scenes" needs an Enterprise licence and that trained models are AGPL-3.0 too [[P]](https://www.ultralytics.com/license). There is no technical reason to take that risk.
2. **SAM 3/3.1 and DINOv3 have a field-of-use clause that matters for defence-adjacent tenants.** The SAM License bars ITAR activities and "end uses prohibited by Trade Controls, including those related to military or warfare purposes… or the development or use of guns or illegal weapons" [[P]](https://github.com/facebookresearch/sam3/blob/main/LICENSE). DINOv3 has the same clause [[P]](https://github.com/facebookresearch/dinov3/blob/main/LICENSE.md). Whether analysing ads for military goods is covered is a legal question. Keep both out of the default path; SAM 2.1 and DINOv2 are Apache-2.0.
3. **"Cuts per second" is an estimate, not ground truth.** On short-form video TransNetV2 scores F1 0.80 at its default threshold [[P]](https://arxiv.org/pdf/2608.29287). On "sudden jumps" (close to the jump cuts common in talking-head ads [U]) one benchmark gives it only 0.26 accuracy (PySceneDetect 0.42) [[P]](https://arxiv.org/html/2604.24762v2). Store detector, version and threshold with every value.
4. **The newest PaddleOCR does not read Ukrainian.** PP-OCRv6 has no `uk`/`ru`/`be`; PP-OCRv5 does [[P]](https://www.paddleocr.ai/main/en/version3.x/pipeline_usage/OCR.html). Pin PP-OCRv5 with the East Slavic recogniser.
5. **Perceptual hashes miss reframed ads.** Meta suggests starting PDQ at distance ≤31 of 256 [[P]](https://github.com/facebook/ThreatExchange/tree/main/pdq). Measured mean distances: JPEG recompression ≈2 bits, 1.5× rescale ≈6, watermark ≈26, 5% crop per side ≈83, 30 px border ≈101 [[P]](https://arxiv.org/pdf/2212.08035) (converted from normalised values). A 9:16 → 4:5 variant needs a learned copy-detection embedding.
6. **Deduplicate before expensive analysis.** At ~20 s per ad, 100k ads take ~23 days on one worker [U].
7. **Do not cluster raw embeddings to find persuasion patterns.** SCAN, which clusters image features, scored 0.99 on object classes but 0.25 on mood (different datasets); clustering criterion-specific text descriptions scored 0.79 on the same mood task [[P]](https://arxiv.org/html/2310.18297v4).
8. **pgvector is enough for MVP and probably for 100k creatives.** Version 1.0.0 (2026-12-08) turns on iterative HNSW scans by default [[P]](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md), which addresses the classic "filter returns too few rows" problem. 100k ads × 12 vectors × 1024-d `halfvec` ≈ 2.5 GB [U].
9. **PostgreSQL 19 shipped without SQL/PGQ.** It was reverted on 2026-09-07 [[P]](https://www.postgresql.org/message-id/E1x3f62-00000003sxF-0zQO@gemulon.postgresql.org); the earliest return is PG 20 [[S]](https://neon.com/postgresql/postgresql-19/sql-pgq-graph-queries).
10. **No Neo4j or GraphRAG.** Your relations are known and typed, so there is nothing for an LLM to extract. In a controlled study GraphRAG lost to plain RAG on single-hop QA (63.0 vs 64.8 F1), won modestly on multi-hop (69.0 vs 67.0), and took 5,560 s vs 135 s to build [[P]](https://arxiv.org/html/2502.11371v3).
11. **SAM 3 is not an 8 GB workhorse.** Meta's 30 ms/image is on an H200; Ultralytics, which quotes that figure, measured ~985 ms/image on an RTX PRO 6000 (mode unclear) [[P]](https://docs.ultralytics.com/models/sam-3/).

## 2. Component tables

### 2.1 Tools

| Component | Recommended | Licence | Commercial OK? | 8 GB? | Alternatives |
|---|---|---|---|---|---|
| Shots, baseline | PySceneDetect 0.7.4 (5 Dec 2026), AdaptiveDetector | BSD-3 [[P]](https://github.com/Breakthrough/PySceneDetect) | Yes | CPU | ContentDetector |
| Shots, main | TransNetV2 | MIT [[P]](https://github.com/soCzech/TransNetV2) | Yes | Yes [U] | PERSIST 1.2.0: code and checkpoint Apache-2.0 [[P]](https://github.com/linty5/PERSIST); AutoShot (MIT repo, Baidu weights) [[P]](https://github.com/wentaozhu/AutoShot) |
| Person / common objects | RF-DETR Medium or Large | Apache-2.0 | Yes, N–L only | Yes: 4.4–6.8 ms on a T4 [[P]](https://github.com/roboflow/rf-detr) | D-FINE (Apache-2.0) [[P]](https://github.com/Peterande/D-FINE), YOLOX (Apache-2.0, last news 2023) [[P]](https://github.com/Megvii-BaseDetection/YOLOX) |
| Product, open vocabulary | MM-Grounding-DINO-T, 50.6 zero-shot COCO AP | Apache-2.0 [[P]](https://huggingface.co/openmmlab-community/mm_grounding_dino_tiny_o365v1_goldg_v3det) | Yes (dataset caveat, §3) | Likely (0.2B params) [U] | Grounding DINO T/B (Apache-2.0) [[P]](https://github.com/IDEA-Research/GroundingDINO); Qwen3-VL grounding (Apache-2.0) [[P]](https://github.com/QwenLM/Qwen3-VL) |
| Masks / tracking | SAM 2.1 tiny/small | Apache-2.0 [[P]](https://github.com/facebookresearch/sam2) | Yes | Likely [U] | SAM 3/3.1: text and visual prompts, video tracking; SAM 3 has 848M params [[P]](https://github.com/facebookresearch/sam3) |
| Face detection only | YuNet | MIT [[P]](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) | Yes | CPU | Not InsightFace models |
| Logo | OCR brand match + region proposals + embedding match to a tenant logo gallery | per model | Yes | Yes [U] | Google Logo Detection: "popular" logos only [[P]](https://docs.cloud.google.com/vision/docs/detecting-logos) |
| OCR | PP-OCRv5 detector + `eslav_PP-OCRv5_mobile_rec` (14 MB) | Apache-2.0 [[P]](https://huggingface.co/PaddlePaddle/eslav_PP-OCRv5_mobile_rec) | Yes | Yes, CPU works | Same model as ONNX in RapidOCR [[P]](https://rapidai.github.io/RapidOCRDocs/main/model_list/), simpler on Windows [U]; Google Vision |
| Near-duplicates | SHA-256 → PDQ/vPDQ → SSCD | ThreatExchange BSD [[P]](https://github.com/facebook/ThreatExchange/blob/main/LICENSE); SSCD MIT [[P]](https://github.com/facebookresearch/sscd-copy-detection) | Yes | Yes [U] | TMK+PDQF for same-length video |
| Audio fingerprint | Chromaprint | LGPL-2.1 as a whole [[P]](https://github.com/acoustid/chromaprint/blob/master/LICENSE.md) | Yes; avoid the FFTW3 build (GPL) | CPU | — |
| Multimodal embedding | Qwen3-VL-Embedding-2B, 64–2048 dims | Apache-2.0 [[P]](https://huggingface.co/Qwen/Qwen3-VL-Embedding-2B) | Yes | Likely in FP16 [U] | SigLIP 2 (Apache-2.0) [[P]](https://huggingface.co/google/siglip2-so400m-patch14-384); BGE-M3 for DNA text |
| Clustering | UMAP + HDBSCAN | BSD-3 [[P]](https://github.com/scikit-learn-contrib/hdbscan) | Yes | CPU | EVoC 0.3.2 (BSD-2, "early beta") [[P]](https://github.com/TutteInstitute/evoc); Toponymy for naming (MIT, beta) [[P]](https://github.com/TutteInstitute/toponymy); BERTopic 0.17.4 |
| No-reference quality | Google UVQ 1.5 | Apache-2.0 [[P]](https://github.com/google/uvq) | Yes | CPU | DOVER is non-commercial [[P]](https://github.com/VQAssessment/DOVER/blob/master/LICENSE) |
| Technical QC | ffprobe; FFmpeg `blackdetect`, `freezedetect`, `blurdetect`, `blockdetect`, `ebur128`; EA IRIS (flashes, BSD-3) [[P]](https://github.com/electronicarts/IRIS) | FFmpeg LGPL; GPL if built so [[P]](https://www.ffmpeg.org/legal.html) | Yes | CPU | VMAF (BSD+Patent) [[P]](https://github.com/Netflix/vmaf) for your own transcodes |
| Speech / music | inaSpeechSegmenter | MIT [[P]](https://github.com/ina-foss/inaSpeechSegmenter) | Yes | CPU | Disable gender detection (on by default) |

### 2.2 Shot detection on fast-cut video

Columns use different protocols; do not compare across them.

| Detector | Short-form set (SHOT/AutoShot) F1 | OmniShotCutBench F1 | Sudden-jump accuracy |
|---|---|---|---|
| PySceneDetect | 73.9% Adaptive, 69.3% Content (own benchmark) [[P]](https://github.com/Breakthrough/PySceneDetect/blob/main/benchmark/README.md) | 0.755 | 0.417 |
| TransNetV2 | 0.799 default / 0.830 best threshold [[P]](https://arxiv.org/pdf/2608.29287) | 0.814 | 0.262 |
| AutoShot | excluded there for training overlap | 0.815 | 0.455 |
| PERSIST | 0.788 / 0.821 (same paper, its authors) | — | authors list jump cuts and wipes as weaknesses |
| OmniShotCut (its authors) | — | 0.881 [[P]](https://arxiv.org/html/2604.24762v2) | 0.759 |

PERSIST's case for ads: at matched recall on its synthetic test it fired 80 false cuts on text overlays against TransNetV2's 420, and 329 vs 476 on flashes [[P]](https://arxiv.org/pdf/2608.29287).

**Keyframes** [U, practice]: the middle frame of each shot; one more per 2 s in long shots; 2–4 fps over the first 3 s (hook); the last frame (CTA). Take the sharpest frame in a small window and drop PDQ duplicates. Shot-aware sampling only tied uniform sampling on Video-MME [[S]](https://arxiv.org/pdf/2603.17374): use shots for addressable evidence, not for a VLM accuracy gain.

### 2.3 OCR for Ukrainian overlays

| Option | Evidence | Verdict |
|---|---|---|
| PP-OCRv5 eslav | 81.6% line accuracy on 7,031 Russian/Belarusian/Ukrainian images [[P]](https://www.paddleocr.ai/main/en/version3.x/algorithm/PP-OCRv5/PP-OCRv5_multi_languages.html); one wrong character fails the line | Default |
| Google Vision | Ukrainian "supported" [[P]](https://docs.cloud.google.com/vision/docs/languages); $1.50 per 1,000 images after 1,000 free [[P]](https://cloud.google.com/vision/pricing) | Second opinion on low-confidence frames; 1k ads × 10 frames ≈ $13.50 |
| PaddleOCR-VL-1.6 | Apache-2.0, ~1B params; card does not mention Ukrainian [[P]](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.6) | Lab test |
| VLM as OCR | Qwen3.6-27B: 14.6% character error, є/е confusion and whole-word hallucinations on handwritten old Ukrainian [[P]](https://aclanthology.org/2026.unlp-1.7.pdf) (a hard domain, not ads) | Correction and meaning, never boxes or times |
| Surya 2.5 | "Results on photos aren't a goal"; weights free only under $5M funding/revenue [[P]](https://github.com/datalab-to/surya) | No |
| EasyOCR, docTR, Tesseract | EasyOCR last released Sept 2024 [[P]](https://github.com/JaidedAI/EasyOCR); docTR's README mentions no Cyrillic model [[P]](https://github.com/mindee/doctr); Tesseract 5.5.6 is current [[P]](https://github.com/tesseract-ocr/tesseract/releases) | Tesseract as a baseline only |

Text timing: sample 2–4 fps, link boxes across frames by overlap plus edit distance, store start, end, box and confidence [U].

### 2.4 Deduplication cascade

| Level | Method | Starting threshold | Typically misses |
|---|---|---|---|
| 0 Exact | SHA-256 of the file and of decoded frames | equality | any re-encode |
| 1 Same asset | vPDQ at 1 fps | Distance 31, quality 50, 80% of frames: the docs' *example* values [[P]](https://github.com/facebook/ThreatExchange/tree/main/vpdq) | crop, border, mirror |
| 2 Edited copy | SSCD `sscd_disc_mixup` at 1 fps + temporal alignment | cosine 0.75 ≈ 90% precision on DISC [[P]](https://github.com/facebookresearch/sscd-copy-detection) | heavy re-edits [U]; also gives false positives on templates |
| 3 Same soundtrack | Chromaprint | calibrate | library music links unrelated ads [U] |
| 4 Semantic variant | Same product + DNA-text similarity + transcript similarity | calibrate on ~300 labelled pairs [U] | depends on DNA tag quality |

- A 2026 dataset paper uses the same order (pHash, then SSCD at 0.75) and names false positives on template content as a limitation [[P]](https://arxiv.org/html/2605.21272). Ads are template-heavy, so also compare OCR text at level 2.
- Drop solid or near-empty frames first: normalised SSCD "completely fails" on them without score normalisation [[P]](https://arxiv.org/html/2306.09489).
- Store matches as edges (pair, method, version, score) and derive *asset → family → concept*. Never merge destructively.

### 2.5 Vector storage

| | pgvector 1.0.0 | Qdrant 1.21.0 (21 Dec 2026) | VectorChord 1.1.1 |
|---|---|---|---|
| Licence | PostgreSQL [[P]](https://raw.githubusercontent.com/pgvector/pgvector/master/LICENSE) | Apache-2.0 [[P]](https://github.com/qdrant/qdrant) | AGPLv3 or ELv2 [[P]](https://github.com/tensorchord/VectorChord) |
| Filters / tenants | Iterative scans, partial indexes, partitioning [[P]](https://github.com/pgvector/pgvector); Postgres RLS | `is_tenant` payload index, tiered shards [[P]](https://qdrant.tech/documentation/guides/multitenancy/); 1.21 can reject reads without a tenant filter [[P]](https://github.com/qdrant/qdrant/releases) | Postgres RLS |
| Hybrid | `sparsevec` (HNSW ≤1,000 non-zeros), fusion in SQL; BM25 via pg_textsearch 1.7 (PostgreSQL licence, PG 17–19) [[P]](https://github.com/timescale/pg_textsearch) | Sparse, BM25 and server-side fusion | Companion BM25 extension |
| Late interaction | Not documented | Native MaxSim multivectors [[P]](https://qdrant.tech/documentation/concepts/vectors/) | Has a MaxSim guide |
| Index dimensions | 2,000 `vector`, 4,000 `halfvec` [[P]](https://github.com/pgvector/pgvector) | up to 65,536 | — |
| Operations | One database, transactional with DNA versions | Second stateful service plus an outbox | Extension; managed-Postgres support unclear |

Skip pgvectorscale: its README calls it early-stage and points to an alpha successor [[P]](https://github.com/timescale/pgvectorscale).

**Move to Qdrant when any one holds** [U, my thresholds]:
- you need late interaction, or fusion over three or more named vectors;
- filtered recall@20 against exact search stays below 0.95 within your latency budget after tuning;
- the HNSW index outgrows RAM (roughly 5–10M vectors at 1024-d `halfvec`, 10–20 GB);
- index builds or vacuum disturb transactional load.

Creative count alone is not a trigger. Knowing Qdrant already lowers the switching cost, so put a `VectorStore` interface in from day one.

### 2.6 Time per 30-second 1080p ad

| Step | Estimate | Basis |
|---|---|---|
| Decode + FFmpeg QC pass | 3–6 s CPU | [U] |
| PySceneDetect Adaptive | ~3.5 s CPU | mean per AutoShot video [[P]](https://github.com/Breakthrough/PySceneDetect/blob/main/benchmark/README.md) |
| OCR, 60 frames × ~5 lines | ~2.3 s on a T4, ~10 s on a Xeon | my arithmetic from per-model times [[P]](https://www.paddleocr.ai/main/en/version3.x/pipeline_usage/OCR.html), excluding pre/post-processing |
| RF-DETR, 60 frames | <1 s TensorRT; ~2 s PyTorch | [P]-derived / [U] |
| Open-vocabulary detection, ~10 keyframes | 2–4 s GPU | [U] |
| PDQ + SSCD + embeddings | 1–3 s GPU | [U] |
| UVQ 1.5 | ~21 s on 8 cores | scaled from 13.8 s per 20 s clip [[P]](https://github.com/google/uvq) |

Without UVQ and the VLM: **~15–25 s with the GPU, ~40–70 s CPU-only** [U]. No published figures exist for this exact card. Run one GPU worker and load models in sequence. Qwen3-VL-4B is ~8.4 GB on disk [[S]](https://docs.voxel51.com/model_zoo/models/qwen3_vl_4b_instruct_torch.html), so it needs quantisation.

## 3. Licence risks

| Item | Fact | Risk | Action |
|---|---|---|---|
| Ultralytics YOLO (incl. YOLO26) | AGPL-3.0, trained models included | **High** | Use RF-DETR |
| SAM 3/3.1, DINOv3 | Military / ITAR / weapons clause | **High** for defence-adjacent tenants | Legal review; default to SAM 2.1, DINOv2 (Apache-2.0) [[P]](https://github.com/facebookresearch/dinov2) |
| InsightFace models | Code MIT; models non-commercial research only [[P]](https://github.com/deepinsight/insightface) | **High** | YuNet; detection, not recognition |
| DOVER | S-Lab License: non-commercial | **High** | UVQ |
| DEIMv2 | Custom licence; commercial use by enquiry [[P]](https://github.com/Intellindust-AI-Lab/DEIMv2) | High | Avoid |
| OmniShotCut | GitHub LICENSE is "MIT + NO CLAUDE" (MITNC-1.0) [[P]](https://raw.githubusercontent.com/UVA-Computer-Vision-Lab/OmniShotCut/main/LICENSE); Hugging Face card says MIT [[P]](https://huggingface.co/uva-cv-lab/OmniShotCut) | Medium, unclear | It excludes Anthropic, its affiliates and, "to the extent operating for the benefit of" Anthropic, systems such as Claude Code, and bars knowingly giving them the work. How that applies to a customer building with Claude Code is unclear: ask the authors or skip it. I opened the repo page before seeing this and have since re-read only the licence; the figures here come from the paper |
| RF-DETR Atto/Femto/Pico/XL/2XL | PML 1.0: commercial self-hosting needs Enterprise [[P]](https://github.com/roboflow/rf-detr) | Medium | Nano–Large only |
| Objects365-trained checkpoints | D-FINE's README says not to assume they are commercially cleared [[P]](https://github.com/Peterande/D-FINE) | Low–medium | Prefer COCO-only weights; the same question may touch other detectors [U] |
| Grounding DINO 1.5/1.6 | Repo is Apache-2.0, but the models are hosted behind an API [[P]](https://github.com/IDEA-Research/Grounding-DINO-1.5-API) | Medium | Use the original or MM- version |
| VectorChord (ELv2) | No offering it as a managed service [[P]](https://www.elastic.co/licensing/elastic-license) | Low | Internal use looks fine [U] |
| FFmpeg, Chromaprint | GPL if built with GPL parts | Low for SaaS | Record build flags |

## 4. Recommendations by tier

### MVP (1k creatives)
- **Measurements:** ffprobe + FFmpeg filters; TransNetV2 with PySceneDetect as cross-check (disagreement = low confidence); PP-OCRv5 eslav; RF-DETR; YuNet; dominant colours by k-means. *Why:* permissive, mostly CPU-capable, repeatable.
- **Derived checks:** intersect text and logo boxes with a **versioned** safe-zone config. Meta's Reels video guide asks for 14% top, 35% bottom, 6% per side [[P]](https://www.facebook.com/business/ads-guide/update/video/instagram-reels). TikTok publishes template files, not numbers, and the zone depends on format, caption length and add-ons [[P]](https://ads.tiktok.com/help/article/tiktok-auction-in-feed-ads?lang=en). For legibility use WCAG contrast, 4.5:1 or 3:1 for large text [[P]](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
- **Dedup:** levels 0–2.
- **Storage:** Postgres + pgvector 1.0; BGE-M3 dense and sparse on DNA text; one visual vector per keyframe.
- **Patterns:** no clustering yet. Tag against a controlled taxonomy and use SQL `GROUP BY`. Meta's 50k-ad study did this: about 23 functional roles, then storyline patterns merged by humans [[P]](https://arxiv.org/html/2601.07850v1). It reports no human-agreement metric, so measure yours.
- **Evaluation first:** hand-label ~100 ads for cuts and ~300 overlay lines for Ukrainian OCR. Everything above is swappable once these sets exist.

### Advanced (10k–100k)
- PERSIST as a TransNetV2 challenger; open-vocabulary products (the VLM names the product, the detector boxes it); tenant logo gallery; audio and semantic dedup; UVQ on own renders.
- **Pattern discovery that resists brand and style:**
  1. Keep one representative per family and cap ads per brand.
  2. Write a separate short description per criterion (hook, angle, proof, offer) with brand and product names masked.
  3. Embed text, not pixels, and remove brand signal. Linear concept erasure (LEACE) raised ARI from 0.148 to 0.268 in one setup where document source was the confounder; it needs labels, is linear only, and did not help with many sparse sources [[P]](https://arxiv.org/html/2507.01234v3).
  4. UMAP with ~30 neighbours, very low `min_dist`, ~10 dimensions [[P]](https://umap-learn.readthedocs.io/en/latest/clustering.html), then HDBSCAN. Keep noise as "unassigned".
  5. Bootstrap: trust clusters with mean Jaccard ≥0.75, drop those below 0.6 [[P]](https://search.r-project.org/CRAN/refmans/fpc/html/clusterboot.html). Report noise share and brand concentration.
  6. LLM proposes names; a human maps them to the taxonomy; version each run.
- Qdrant if a §2.5 trigger fires.

### Research Lab
- SAM 3.1 (after legal review) on rented GPU; MaxSim retrieval over keyframes; EVoC/Toponymy; PaddleOCR-VL and VLM OCR against the Ukrainian set; fine-tuning the eslav recogniser on synthetic overlay text; a graph projection only if a real path query appears.

### Data model instead of a graph database
Brand → product → audience → angle → hook → creative → result is three to five joins.
- **Vocabulary:** `brand`, `product`, `audience`, `term` (angle, hook, offer; `parent_id` tree). Recursive CTEs with built-in `CYCLE` detection cover trees [[P]](https://www.postgresql.org/docs/19/queries-with.html).
- **Content:** `asset`, `creative`, `creative_family`, `asset_match`.
- **DNA:** immutable `dna_version` (schema version, extractor versions, JSONB payload) and `dna_tag` (term, confidence, source = rule / cv / vlm / human, evidence = shot, time, box).
- **Outcome:** `placement`, `performance_fact` (creative, placement, date, metrics).
- **Patterns:** `pattern_run`, `pattern_member`.

**Revisit a graph** only for variable-depth paths beyond ~4 hops, or a user-facing graph explorer [U], and then as a read projection. Options: Apache AGE (Apache-2.0, up to PG 18, not 19) [[P]](https://github.com/apache/age); Neo4j Community (GPLv3, no automatic HA) or Aura from $0.09/GB-hour [[P]](https://neo4j.com/pricing/). Kuzu was archived in October 2025; LadybugDB is a fork [[S]](https://www.theregister.com/2025/10/14/kuzudb_abandoned/). Microsoft GraphRAG is "largely in maintenance mode" [[P]](https://github.com/microsoft/graphrag). LightRAG (MIT) runs on Postgres but makes an LLM call per chunk [[P]](https://github.com/HKUDS/LightRAG). Graphiti (Apache-2.0) targets agent memory [[P]](https://github.com/getzep/graphiti).

## 5. Traps and myths

- **"VMAF measures ad quality."** It needs a reference video [[P]](https://ayosec.github.io/ffmpeg-filters-docs/8.0/Filters/Video/libvmaf.html), so it works for your transcodes, not competitors' ads.
- **FFmpeg defaults suit television.** `blackdetect` [[P]](https://ffmpeg.org/ffmpeg-filters.html) and `freezedetect` [[P]](https://ayosec.github.io/ffmpeg-filters-docs/8.0/Filters/Video/freezedetect.html) both wait 2 s, and `ebur128` targets −23 LUFS [[P]](https://ayosec.github.io/ffmpeg-filters-docs/8.0/Filters/Multimedia/ebur128.html). Try ~0.2–0.5 s for ads [U], and store measured loudness rather than pass/fail.
- **"A BM25 extension solves Ukrainian search."** Postgres ships no Ukrainian stemmer; you add a Hunspell dictionary [[P]](https://www.postgresql.org/docs/19/textsearch-dictionaries.html) or use BGE-M3 sparse vectors.
- **"Humans agree on persuasion strategy (κ = 0.72)."** The raw average kappa is 0.55; 0.72 is after dividing by a 0.76 maximum [[P]](https://ar5iv.labs.arxiv.org/html/2208.09626). Expect that ceiling for VLM tags.
- **"Benchmarks show pgvector beats Qdrant."** The 2026 MariaDB test compared February 2026 pgvector with Qdrant **1.5.1** [[P]](https://mariadb.org/big-vector-search-benchmark-10-databases-comparison/). It says nothing about 1.21.
- **HDBSCAN silently drops data.** BERTopic left 18.8% of documents as outliers on average, up to 27.8%, in a preprint promoting a rival method [[P]](https://arxiv.org/pdf/2602.19079).
- **UMAP can invent clusters.** Its docs warn of lost density and "false tears" [[P]](https://umap-learn.readthedocs.io/en/latest/clustering.html).
- **A VLM is not a measuring device.** Times, boxes, counts and loudness come from code; the VLM interprets them.
- **"Deterministic" needs pinning:** weights hash, runtime, decoder version and thresholds belong in the DNA record.

## 6. Could not verify

- Any benchmark for stylised **Ukrainian overlay text**, or a Ukrainian-only score for the eslav model.
- Any measured speed on an RTX 4060 Ti 8 GB; VRAM needs of SAM 3 (sources disagree).
- A direct study showing ad embeddings cluster by brand. My claim is inferred from the document-source and image-criterion papers.
- Whether the SAM/DINOv3 clause reaches ad analysis for sellers of military goods.
- The DEIMv2 licence text (404) and which OmniShotCut licence governs the weights.
- Thresholds for semantic variants and audio matches: none published that I found.
- The common "−14 LUFS for social" target; Meta's Stories safe zone (page body did not load).
- pgvector 1.0 availability on managed Postgres; Neo4j's edition-by-edition feature table.
- Speed figures for TransNetV2 or PERSIST.

## 7. Sources

Every link above is the source for its claim. The most load-bearing:

- Shots: [PERSIST paper](https://arxiv.org/pdf/2608.29287), [OmniShotCut paper](https://arxiv.org/html/2604.24762v2), [PySceneDetect benchmark](https://github.com/Breakthrough/PySceneDetect/blob/main/benchmark/README.md)
- Licences: [SAM](https://github.com/facebookresearch/sam3/blob/main/LICENSE), [DINOv3](https://github.com/facebookresearch/dinov3/blob/main/LICENSE.md), [Ultralytics](https://www.ultralytics.com/license), [RF-DETR](https://github.com/roboflow/rf-detr), [InsightFace](https://github.com/deepinsight/insightface)
- OCR: [PaddleOCR language table](https://www.paddleocr.ai/main/en/version3.x/pipeline_usage/OCR.html), [PP-OCRv6](https://www.paddleocr.ai/v3.7.0/en/version3.x/algorithm/PP-OCRv6/PP-OCRv6.html), [PP-OCRv5 multilingual](https://www.paddleocr.ai/main/en/version3.x/algorithm/PP-OCRv5/PP-OCRv5_multi_languages.html)
- Dedup: [hash distances](https://arxiv.org/pdf/2212.08035), [SSCD](https://github.com/facebookresearch/sscd-copy-detection), [Meta video similarity challenge](https://arxiv.org/html/2306.09489)
- Patterns: [criterion-conditioned clustering](https://arxiv.org/html/2310.18297v4), [embedding deconfounding](https://arxiv.org/html/2507.01234v3), [MLLM-VADStory](https://arxiv.org/html/2601.07850v1)
- Storage: [pgvector changelog](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md), [Qdrant releases](https://github.com/qdrant/qdrant/releases), [Qdrant capacity planning](https://qdrant.tech/documentation/guides/capacity-planning/), [RAG vs GraphRAG](https://arxiv.org/html/2502.11371v3), [SQL/PGQ revert](https://www.postgresql.org/message-id/E1x3f62-00000003sxF-0zQO@gemulon.postgresql.org)
