# GPU infrastructure, inference serving and self-hosting economics

Checked 2026-12-28. **[P]** = primary page opened. **[S]** = secondary source or search summary. **[U]** = my calculation or inference. Prices are USD per GPU-hour, excluding VAT, unless stated.

## 1. Key findings

1. **Store GPU prices as versioned data.** RunPod's RTX 4090 rose from $0.69 in July [S](https://www.usagepricing.com/blueprint/activity/runpod-2026-09-20-secure-cloud-price-hike) to $0.89 now [P](https://www.runpod.io/pricing). November brought the third rise since September, without notice [S](https://www.usagepricing.com/blueprint/activity/runpod-2026-11-12-secure-cloud-serverless-hike). Modal raised top-tier rates on 2 December [S](https://pricingsaas.com/news/article/modal-raised-rates-on-its-top-tier-gpus).
2. **Buy hosted inference first, including video.** A 5 s clip costs $0.10 (Wan 2.2 turbo, silent) to $0.20 (H3 Max Turbo, 768p with audio [P](https://runware.ai/minimax-h3)). With modest labour counted, self-hosting breaks even at roughly 760–2,600 clips a month (section 4) [U]. Annotating 100,000 images costs only $25–114 by API [U].
3. **Use few-step (distilled) video models.** Wan 2.2 at 20 steps costs from $0.26 (A5000, 57 min) to $0.94 (H200, 11 min) per 720p clip at today's RunPod pod prices ([U]; timings [P](https://www.runpod.io/articles/guides/best-gpu-for-ai-video)). fal's turbo endpoint charges $0.10 [P](https://fal.ai/models/fal-ai/wan/v2.2-a14b/image-to-video/turbo/llms.txt).
4. **Default video card: RTX PRO 6000 96 GB. Use an RTX 5090 for models that fit 32 GB.** RunPod timed Wan 2.2 at 656 s on the PRO 6000, 642 s on H200 and 616 s on H100 [P](https://www.runpod.io/articles/guides/best-gpu-for-ai-video). Two other tests found the PRO 6000 44% [S](https://www.tokenwatt.io/blog/rtx-pro-6000-blackwell-llm-video-benchmark.html) and 69% [P](https://raw.githubusercontent.com/Video-Rebirth/hyperflow-h3-flash/main/README.md) slower than H200. Even then it is cheaper per clip at RunPod serverless rates ($3.69 against $6.99) [U].
5. **4-bit speedups depend on GPU generation.** NVFP4 needs Blackwell (RTX 50 series, PRO 6000). Nunchaku's 4-bit kernels do not support H100/H200 [P](https://huggingface.co/blog/nunchaku-diffusers).
6. **Fast-start features do not remove the first cold start.** RunPod FlashBoot resumes in ~200 ms only while a paused container survives on that host [P](https://www.runpod.io/blog/serverless-gpu-cold-starts-flashboot). A four-request test took 456, 7.6, 122 and 7.4 s [S](https://dev.to/sergeyshmakov/how-runpod-flashboot-actually-works-4-request-test-49of). Make every GPU call an asynchronous job.
7. **Upload outputs to your own storage before marking a job done.** RunPod keeps asynchronous results for 30 minutes and retries webhooks twice [P](https://docs.runpod.io/serverless/endpoints/send-requests.md).
8. **Primary: RunPod Serverless. Fallback: Modal.** RunPod runs ordinary containers, offers 4090/5090/PRO 6000 and has EU data centres. Modal has no GeForce cards, and its GPU functions cannot opt out of pre-emption [P](https://modal.com/docs/guide/preemption).
9. **Skip Kubernetes, Triton and Dynamo for now.** They pay off with several steadily busy GPUs or many small shared models [U].
10. **LoRA compute is cheap: roughly $1–13 for most runs.** Dataset work and evaluation cost more [U].
11. **Licences decide which model you may self-host.** At any revenue, LTX-2.5 needs a commercial licence for a product that "directly competes" with Lightricks, and it bans "military or weapons use" [P](https://ltx.io/model/license). An ad-creative tool may fall under the first clause, so get written permission [U]. MiniMax-H3 weights exclude the EU, UK, US and South Korea; its hosted API does not [P](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/QA-about-License.md). Wan 2.2 with LightWan is Apache-2.0 [P](https://huggingface.co/lightx2v/LightWan2.2-A14B). The model registry needs licence, territory, use and revenue fields.

## 2. Prices, billing and cold starts (2026-12-28)

**Pods and VMs, on demand (spot or interruptible in brackets)**

| GPU | RunPod Secure [P] | Vast.ai range; median [P] | Nebius [P] | Verda [P] | Lambda [P] | Reference |
|---|---|---|---|---|---|---|
| L4 24 GB | 0.69 | – | – | – | – | Scaleway 0.84, OVH 1.00 [S] |
| A5000 / A10 | 0.27 / – | – | – | – | – / 1.29 | – |
| RTX 4090 24 GB | 0.89 | 0.33–0.61; 0.45 (0.28) | – | – | – | Market median 0.45 [S] |
| RTX 5090 32 GB | 1.39 | 0.40–0.68; 0.60 (0.32) | – | – | – | Market median 0.69 [S] |
| L40S 48 GB | 1.09 | 0.64–0.76 | 1.55 (0.74) | 1.43 (0.57) | – | AWS 1.86 [S] |
| RTX 6000 Ada 48 GB | 1.09 | 0.54–0.62 | – | 1.77 (0.88) | – | – |
| RTX PRO 6000 96 GB | 2.69 | 1.27–1.54; 1.41 | 1.80 (from 0.79) | 3.05 (1.22) | – | Hetzner €1.60 [P]; AWS 3.36 (2.57) [S] |
| A100 80 GB | 2.09–2.19 | 0.74 (one offer) | – | 1.98 (0.79) | 3.19 (8× only) | Index 0.91 [P] |
| H100 80 GB | 2.89 PCIe; 4.39 SXM | 2.54 (one offer) | 4.50 (from 0.79) | 5.68 (2.27) | 3.79 PCIe; 4.89 SXM | AWS 5.97, index 2.66 [P] |
| H200 141 GB | 5.29 | – | 5.40 (from 0.79) | 7.98 (3.19) | – | AWS 6.87–7.90, index 4.98 [P] |

Sources: [RunPod](https://www.runpod.io/pricing) (page dated 15 Dec), [Vast.ai live offers](https://console.vast.ai/api/v0/bundles/) (verified hosts, cheapest single-GPU offers), [Nebius](https://nebius.com/prices), [Verda](https://verda.com/pricing), [Lambda](https://lambda.com/pricing), [Hetzner](https://www.hetzner.com/dedicated-rootserver/matrix-gpu/), [AWS capacity blocks](https://aws.amazon.com/ec2/capacityblocks/pricing), [Vantage](https://instances.vantage.sh/aws/ec2/g7e.2xlarge), [Ornn index](https://data.ornn.com/) (27 Dec), [GetDeploying](https://getdeploying.com/gpus/nvidia-rtx-4090).

**Serverless with scale-to-zero**

| GPU | RunPod [P] | Modal [P] | Cerebrium [P] | Others [P] |
|---|---|---|---|---|
| L4 | 0.75 | 0.74 | 0.80 | Cloud Run ≈1.05 all-in [U]; Baseten 1.70 |
| A5000 / A10 | 0.75 / – | – / 0.99 | – / 1.10 | Baseten A10G 1.21 |
| RTX 4090 | 1.34 | – | – | Beam 0.69, ≈2.08 all-in [U] |
| RTX 5090 | 1.89 | – | – | Vast Serverless: same as its instances |
| L40S / 6000 Ada | 1.89 | 1.99 / – | 1.95 / – | Verda 1.43 / 1.77; Replicate L40S 3.51 |
| RTX PRO 6000 | 3.69 | 3.39 | 2.50 | Cloud Run ≈3.19 all-in [U]; Koyeb 2.20 [S]; fal 4.00; Baseten 5.00 |
| A100 80 GB | 2.99 | 2.69 | 2.10 | Replicate 5.04 |
| H100 | 5.89 | 4.29 | 3.40 | Beam 3.50; fal 4.50; Together 5.49; Baseten 6.50 |
| H200 | 6.99 | 4.99 | 4.20 | Beam 3.99; fal 6.00; Together 5.99 |

Modal, Cerebrium and Beam bill CPU and RAM separately. A PRO 6000 worker with 4 cores and 64 GiB is about $4.09 on Modal ($4.70 pinned to the EU) and $3.11 on Cerebrium [U]. Sources: [Modal](https://modal.com/pricing), [Cerebrium](https://www.cerebrium.ai/pricing), [Cloud Run](https://cloud.google.com/run/pricing), [Beam](https://www.beam.cloud/pricing), [fal](https://fal.ai/pricing), [Baseten](https://www.baseten.co/pricing/), [Replicate](https://replicate.com/pricing), [Together](https://www.together.ai/pricing).

**Billing rules that change the real cost**

| Provider | Billing | Storage and egress | EU and credits |
|---|---|---|---|
| RunPod | Per second. Model load and idle timeout (default 5 s) are billed; image pulls are not [P](https://docs.runpod.io/serverless/pricing) | Network volume $0.09/GB/month, no egress fee [P](https://www.runpod.io/pricing). Global Volumes: 100 GB free, then $0.09 [P](https://docs.runpod.io/storage/globalvolume/overview.md) | Romania, Czechia, Iceland, Norway volumes [P](https://docs.runpod.io/storage/s3-api). $1K credits if raised under $1M [P](https://www.runpod.io/startup-program) |
| Modal | Per second; 60 s default idle window [P](https://modal.com/docs/guide/cold-start) | $0.09/GiB/month after 1 TiB; egress $0.04/GiB after 1 TiB [P](https://modal.com/pricing) | EU ×1.15 [P](https://modal.com/docs/guide/region-selection). $30/month free; startup credits need VC money [P](https://modal.com/startups) |
| Vast.ai | Per second; serverless has no premium, loading is billed [P](https://docs.vast.ai/serverless/pricing) | Hosts set storage and bandwidth rates; storage bills while stopped [P](https://docs.vast.ai/guides/instances/pricing.md) | Location depends on host |
| Cloud Run | GPU billed for the whole instance lifetime [P](https://docs.cloud.google.com/run/docs/configuring/jobs/gpu). Idle GPU services can stay up 10 min [P](https://docs.cloud.google.com/run/docs/about-instance-autoscaling), so use Jobs | Not checked | Netherlands has L4 and PRO 6000; 3-GPU default quota [P] |
| Nebius | Spot repriced as often as every 15 min [P](https://nebius.com/prices) | Shared disk $0.08/GiB/month; network egress free [P] | PRO 6000 in eu-south1, uk-south2 [P](https://docs.nebius.com/compute/virtual-machines/types) |
| Verda | Serverless bills in **10-minute blocks** [P](https://verda.com/serverless-containers) | Not checked | Finland |
| Hetzner | 24 GB €214/month; PRO 6000 Max-Q €999/month; setup about one month's fee [P](https://www.hetzner.com/dedicated-rootserver/matrix-gpu/) | Unlimited traffic [P] | Germany, Finland |

Credits without investors: AWS Activate gives $1,000 to self-funded startups [P](https://aws.amazon.com/aws-startups/learn/everything-you-need-to-know-about-aws-activate-credits/). Google's Start tier gives $2,000 to companies under two years old with a working MVP and plans to raise [P](https://cloud.google.com/startup).

**Cold starts**

- RunPod cut a 32B model on 2× H200 from a median 324 s to ~91 s by persisting the vLLM compile cache, prefetching weights and building fewer CUDA graphs [P](https://www.runpod.io/blog/cut-vllm-cold-starts-runpod-serverless).
- RunPod's model cache is not billed, but takes one Hugging Face model per endpoint and downloads every quantisation in the repository [P](https://docs.runpod.io/serverless/endpoints/model-caching.md).
- A network volume pins workers to one data centre [P](https://docs.runpod.io/storage/network-volumes). Global Volumes avoid that and suit large weight files, not application installs [P](https://www.runpod.io/blog/global-volumes-arent-network-volumes).
- Modal's GPU memory snapshots cut vLLM with a 0.5B model from 45 to 5 s [P](https://modal.com/blog/gpu-mem-snapshots). They are still alpha and do not speed up weight loading [P](https://modal.com/docs/guide/memory-snapshot), so expect little for 20–60 GB video models [U].
- NVIDIA Snapshot restores in 3.6–42.7 s instead of 1.5–19 min, on Kubernetes with identical GPU and driver [P](https://developer.nvidia.com/blog/start-and-restore-gpu-workloads-in-seconds-with-nvidia-snapshot).

**Pattern to adopt [U]:** job row in Postgres → queue → provider's async call → webhook plus a polling reconciler → object storage. Keep weights out of the image. Group jobs by model and LoRA so several share one wake-up.

## 3. Serving stacks and acceleration

| Stack | Status | Use when | Overkill or wrong when |
|---|---|---|---|
| ComfyUI, frozen graph | v0.50.0, 23 Dec; near-weekly releases [P](https://github.com/comfyanonymous/ComfyUI/releases) | Exploration; a frozen graph in a pinned image can serve production | Custom nodes left unpinned |
| worker-comfyui (RunPod) | 5.11.0 pins ComfyUI 0.34.0 [P](https://github.com/runpod-workers/worker-comfyui/releases) | Starting point for your own image | Used as is: the template holds only FLUX.1-dev [P](https://docs.runpod.io/tutorials/serverless/comfyui.md) |
| Comfy Cloud / Comfy API | Plans $20–100/month; PRO 6000 $3.49/h [P](https://comfy.org/pricing.md) | Demos | Core dependency |
| Diffusers or LightX2V worker | LightX2V covers Wan 2.2, LTX-2.x, Qwen-Image, Z-Image; FP8/INT8/NVFP4 [P](https://github.com/ModelTC/LightX2V) | **Default for self-hosted endpoints**: one pinned model, typed input, file output | Graphs still change weekly |
| vLLM | v0.36.0, 25 Dec; 0.34 had breaking changes, so pin versions [P](https://github.com/vllm-project/vllm/releases) | Batched VLM serving, own fine-tunes | Low volume |
| SGLang (incl. Diffusion) | v1.0.1, 22 Dec; loads GGUF and ComfyUI FP8 files [P](https://github.com/sgl-project/sglang/releases) | Shared prompt prefixes; diffusion server trials | As a second LLM engine without need |
| vLLM-Omni | v0.34.0 stable, 22 Nov [P](https://github.com/vllm-project/vllm-omni/releases) | Standard API for image/video with caching | MVP |
| LMDeploy | 0.18.0, 28 Sep [P](https://github.com/InternLM/lmdeploy/releases) | A chosen model runs better here than on vLLM [U] | By default |
| Ollama / llama.cpp | Ollama 0.40.26, 24 Dec [P](https://github.com/ollama/ollama/releases) | Local development | Concurrent production traffic [U] |
| FastVideo / xDiT | Distillation framework [P](https://github.com/hao-ai-lab/FastVideo) / multi-GPU inference [P](https://github.com/xdit-project/xDiT) | Research Lab | Throughput: run N jobs on N GPUs instead [U] |
| Triton | Alive: 2.76.0, 22 Dec, monthly; no Windows build [P](https://github.com/triton-inference-server/server/releases) | Many small ONNX/TensorRT vision models sharing a GPU | Two or three large models, as here |
| NVIDIA Dynamo | 1.8.0, 18 Dec; multi-node LLM serving on Kubernetes [P](https://github.com/ai-dynamo/dynamo/releases) | Tens of GPUs [U] | This product |
| TensorRT / TensorRT-LLM | Compiled per GPU type [U] | One model, fixed shapes, steady volume | Models and LoRAs change often |
| ONNX Runtime | 1.32.0, 13 Nov [P](https://github.com/microsoft/onnxruntime/releases) | OCR, CLIP, detectors on CPU or L4 | Large diffusion models |
| Ray Serve | Ray 2.61.0, 5 Dec [P](https://github.com/ray-project/ray/releases) | Multi-model graphs on your own cluster | Single-model endpoints |
| KServe | 0.21.0 stable [P](https://github.com/kserve/kserve/releases) | An existing Kubernetes platform | One developer |
| LitServe / BentoML | LitServe 0.2.19, Sep [P](https://github.com/Lightning-AI/LitServe/releases); BentoML joined Modular [S](https://modular.com/blog/bentoml-joins-modular) | Thin batching API on your own server | Serverless handlers already do this |

**Acceleration**

| Technique | Evidence | Cost or limit |
|---|---|---|
| Step distillation | Wan 2.2 720p on H200: 642.8 → 79.0 s with 4 steps | Average motion halves and the same seed gives another video. Usable clips 76% against 70%, judged at 640×640 [S](https://jarvislabs.ai/blog/wan-2-2-lightning-different-video) |
| Caching | H200: Qwen-Image 20.0 → 10.5 s; Qwen-Image-Edit 51.5 → 21.6 s [P](https://vllm.ai/blog/2025-12-19-vllm-omni-diffusion-cache-acceleration). EasyCache claims 2.1–3.3× [S](https://arxiv.org/abs/2507.02860) | Little left to skip at 4–8 steps [U] |
| FP8 | Wan 2.2 against fp16: 6% faster on H100, 11% on PRO 6000 [P](https://www.runpod.io/articles/guides/best-gpu-for-ai-video) | Saves memory more than time |
| NVFP4 (Nunchaku) | PRO 6000: 3.00 → 2.27 s, or 1.68 s compiled; 31.1 → 20.6 GB [P](https://huggingface.co/blog/nunchaku-diffusers) | Blackwell only; some visible loss [S](https://github.com/FurkanGozukara/Stable-Diffusion/discussions/357) |
| GGUF Q8 | BF16 is 10–28% faster in three image models [S] (same test) | Use it to fit memory |
| SageAttention 2 | Wan 720p: H200 155 → 95 s; PRO 6000 223 → 171 s [S](https://www.tokenwatt.io/blog/rtx-pro-6000-blackwell-llm-video-benchmark.html) | Weaker gain on Blackwell |
| LightWan: 4 steps + NVFP4 + sparse attention | Vendor claim, RTX 5090, 720p image-to-video: 2,685 → 26.7 s [P](https://huggingface.co/lightx2v/LightWan2.2-A14B) | Blackwell only; no quality metrics or independent test found |
| Multi-GPU | 8× H100: 1,041.5 → 155.1 s [S](https://lyceum.technology/magazine/running-wan-2-2-on-cloud-gpu-vram/) | 6.7× faster, ~19% dearer per clip [U] |

**Seconds per ~5 s clip**

| Workload | H100 / H200 | PRO 6000 | RTX 5090 / 4090 |
|---|---|---|---|
| Wan 2.2 A14B, 40 steps, 720p (480p) | 1,041.5 (326.9) / – [S] | – | – |
| Same, 20 steps, 1280×704, FP8 | 616 / 642 [P] | 656 [P] | 1,297 (fp16) / 1,546 [P] |
| Same, 8 steps, 720p | – / 155 [S] | 223 [S] | – |
| Same, 4 steps, 720p | – / 79 [S] | 81–134 [U] | 26.7 claimed (LightWan) [P] / – |
| HyperFlow (H3-based), 6 steps, 768p, 5.2 s | – / 36 [P] | 61 [P] | 92 / 130 [P](https://raw.githubusercontent.com/Video-Rebirth/hyperflow-h3-flash/main/README.md) |
| Wan 2.2 5B, 720p | – / 16 with 3 steps [S](https://hao-ai-lab.github.io/blogs/fastvideo_post_training) | – | – / 535 undistilled [S] |
| LTX-2.3, 8 steps, 768×512, 3.9 s | 11.3 / 8.1 [P] | 7.5 [P] | 15.3 / 15.8 [P] |
| LTX-2.5 INT8, 1280×704 with audio | – | – | 36.8 warm, 40–56 first [S](https://dev.to/furkangozukara/ltx-25-in-comfyui-setup-vram-speed-audio-and-low-vram-runs-40ee) / – |

Unlinked figures come from the RunPod, TokenWatt, Jarvislabs and Lyceum pages linked above.

## 4. Break-even and training costs

- **Cost per job** = P × (T_run + (T_cold + T_idle) ÷ N) ÷ S, where P is price per second, N is jobs per wake-up and S is the share of usable outputs.
- **Break-even volume** = F ÷ (C_api − C_gpu), where F is fixed monthly cost, including labour.
- **Always-on GPU**: capacity = 2,628,000 s per month ÷ T_run; utilisation = jobs ÷ capacity.

**A. Image-to-video, ~5 s, 720p class, bursty load: hosted wins at MVP volume.**
- Hosted: Wan 2.2 turbo **$0.10**, silent [P](https://fal.ai/models/fal-ai/wan/v2.2-a14b/image-to-video/turbo/llms.txt). H3 Max Turbo with audio, 5 × $0.04 = **$0.20** [P](https://runware.ai/minimax-h3). LTX-2.5 Fast, 6 s minimum × $0.09 = **$0.54** [P](https://fal.ai/models/lightricks/ltx-2.5/image-to-video/fast/llms.txt).
- RunPod serverless 5090: $1.89 ÷ 3,600 = $0.000525/s. A job that wakes its own worker also pays 90 s of loading (assumed) and 5 s idle.
- LightWan: 26.7 s warm = $0.014; alone 121.7 s = $0.064. LTX-2.5: 36.8 s warm = $0.019; alone 56 + 95 = 151 s = $0.079.
- Fixed cost: $9 storage + $83 labour ($1,000 over 12 months) = $92/month.
- LightWan against $0.10: 92 ÷ 0.036 ≈ **2,600 clips/month**, or ≈ 1,200 with five jobs per wake-up.
- LTX-2.5 against $0.20: 92 ÷ 0.121 ≈ **760**, or ≈ 200 against its own $0.54 API. LTX-2.5 needs licence clearance first.

**B. Wan 2.2, steady load: utilisation decides.**
- FP8, 4 steps: 79 s on H200 = $0.153 on RunPod serverless. PRO 6000 at 81–134 s = $0.083–0.137. No real saving against $0.10.
- Nebius PRO 6000: $1.80 × 730 = $1,314/month = 13,140 clips at $0.10. Capacity is 19,600–32,600 clips, so break-even is **40–67% utilisation**.
- LightWan on a RunPod 5090 pod: $1.39 × 730 = $1,015/month = 10,150 clips, about **10%** of capacity, if the vendor timing holds.

**C. VLM annotation, 100,000 images/month (1,300 input + 300 output tokens each): API.**
- Gemini 2.5 Flash-Lite: $13 + $12 = $25. Gemini 3.5 Flash-Lite: $39 + $75 = $114. Batch halves both ([P](https://aistudio.google.com/docs/pricing) prices).
- Self-hosted at an assumed 2 images/s: 13.9 h = $17 on a RunPod serverless A6000 ($1.22/h).
- With $83/month of labour, break-even is ≈ 208,000 images/month against 3.5 Flash-Lite batch. Against 2.5 Flash-Lite batch there is none.

**D. Speech and embeddings.**
- 10,000 clips × 30 s = 83.3 h. Groq: $3.33 [P](https://console.groq.com/docs/speech-to-text). RunPod serverless L4 at 31.5× real time [P](https://www.runpod.io/articles/guides/best-gpu-for-whisper): $1.98 plus cold starts. Use the API.
- 50M tokens: $10 on Gemini, or about $0.11 with bge-m3 on an A5000 worker (~190 texts/s [P](https://www.runpod.io/blog/gpu-embedding-workloads-benchmark)). Self-host: it is easy, and the vector index stays independent of a vendor.

**Serverless or pod (PRO 6000):** against RunPod serverless at $3.69, a RunPod pod wins above 73% billed hours, Nebius above 49% and Vast.ai above 38% [U].

**Training**

| Job | GPU and time | Cost |
|---|---|---|
| FLUX.2 klein 4B LoRA, 15–40 images | 4090, ~1 h [P](https://huggingface.co/blog/black-forest-labs/flux-2-klein-lora) | $0.45–0.89 [U] |
| klein 9B / Z-Image LoRA, managed | fal, per 1,000 steps | $4.30 [P](https://fal.ai/models/fal-ai/flux-2-klein-9b-base-trainer/llms.txt) / $2.26 [P](https://fal.ai/models/fal-ai/z-image-trainer/llms.txt) |
| Qwen-Image-2512 LoRA, managed | fal, per 1,000 steps | ~$0.95 [S, search snippet] |
| Wan 2.2 LoRA | fal, 400 steps; DIY reports span 4–72 h [S](https://www.spheron.network/blog/fine-tune-flux2-wan-lora-cost-gpu-cloud-2026/) | $1.60–2.00 [P](https://fal.ai/learn/devs/how-to-fine-tune-wan-with-the-api); DIY up to ~$52 [S] |
| LTX-2.x LoRA | 80 GB standard, 32 GB with INT8 [P](https://ltx.io/blog/hardware-for-ai-video-models); 3–5 h reported [S](https://wavespeed.ai/blog/posts/ltx-2-3-lora-training-guide-2026) | $8–13 on a PRO 6000 pod [U] |
| Qwen3-VL-8B 4-bit fine-tune, 500 steps | A100 80 GB, ~25 min [P](https://huggingface.co/datasets/uv-scripts/training/raw/main/README.md) | ~$0.91 [U] |

Qwen3.5 LoRA in bf16 needs 3 GB (0.8B), 5 GB (2B), 10 GB (4B), 22 GB (9B) or 56 GB (27B); Unsloth advises against QLoRA for it [P](https://unsloth.ai/docs/models/qwen3.5/fine-tune). Budget 5–10 runs per finished adapter [U].

## 5. Recommendations

**Provider by workload**

| Workload | Primary | Fallback | Lock-in |
|---|---|---|---|
| Experiments, ComfyUI | Local card, then RunPod pod | Vast.ai, with non-sensitive data | None: container plus files |
| Async production, scale-to-zero | **RunPod Serverless** | **Modal**; Cloud Run Jobs for an EU hyperscaler | RunPod low. Modal medium: Python decorators define the infrastructure |
| Steady load | Nebius PRO 6000 | Hetzner | Low |
| Training | RunPod or Vast.ai pod, checkpoints to S3 | fal trainers | Low: adapters are portable |

Limit lock-in with one internal interface (submit, status, cancel, webhook), one container image, weights in your own bucket and outputs in your own storage [U].

**MVP**
- Buy VLM, speech recognition, image and video generation through adapters. Run bge-m3 yourself.
- Self-host **one** endpoint, for learning and as a price hedge rather than for savings: LightWan2.2 image-to-video (Apache-2.0) in the LightX2V container on a RunPod 5090, 1–2 workers maximum. Accept it only if speed and motion hold up on ~50 of your own inputs.
- *Alternative models:* FLUX.2 klein 4B (Apache-2.0 [P](https://huggingface.co/blog/black-forest-labs/flux-2-klein-lora)) on a 4090. LTX-2.5 only with Lightricks' written permission.
- *Alternative provider:* the same worker on Modal, which means a PRO 6000. *Switch if* p95 queue delay exceeds 5 minutes for a week or the price rises 20%.

**Advanced**
- Fine-tuned Qwen-VL on vLLM, once it beats the API on your evaluation set. Image workers, distilled Wan, per-tenant LoRA.
- Rewrite any busy ComfyUI graph as a Diffusers or LightX2V worker.
- *Switch triggers [U]:* above ~50% busy hours for two weeks, add a dedicated GPU and keep serverless for peaks. Above ~$150–250/month of API spend on one modality with equal quality, self-host it.
- *Cheaper alternative:* Vast.ai Serverless, whose 5090 median is a third of RunPod's serverless rate. Use it only for data you may expose to third-party hosts.

**Research Lab** (cap ~$50–100/month [U])
- vLLM-Omni against SGLang Diffusion; Nunchaku and caching on one image model; FastVideo distillation.
- One weekend of K3s, GPU Operator and KEDA on a rented VM, and Triton with small scoring models.

**Kubernetes: when?** Consider it at about 3–5 GPUs busy most of the day, or when a customer needs deployment in their own cloud [U]. Scaling pods to zero saves nothing unless nodes also stop [U].
- KEDA 2.21 scales on NATS JetStream, RabbitMQ, Redis or Temporal queues [P](https://keda.sh/docs/latest/scalers/). It has no built-in GPU scaler [P](https://www.cncf.io/blog/2026/05/27/gpu-autoscaling-on-kubernetes-with-keda-building-an-external-scaler/), and queue depth is the better signal here [U].
- Kueue adds batch quotas, but Red Hat calls its combination with KEDA "not officially supported" [P](https://developers.redhat.com/articles/2025/08/26/optimize-gpu-utilization-kueue-and-keda).
- Time-slicing gives no memory or fault isolation, and DCGM-Exporter then cannot attribute metrics to containers. MIG does isolate [P](https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/gpu-sharing.html). RunPod rents MIG slices without a cluster: 24 GB at $0.69, 48 GB at $1.39 [P](https://www.runpod.io/pricing).

**Observability and cost control**
- On serverless you do not control the host, so DCGM is not an option [U]. Record per attempt: tenant, model and LoRA version, GPU type, price version, queue, cold and run seconds, estimated cost, outcome.
- Reconcile daily against RunPod's billing API, which returns hourly buckets per endpoint [P](https://docs.runpod.io/api-reference-v2/billing/get-serverless-billing-history.md).
- Reserve cost against tenant and platform budgets **before** queueing. Then set maximum workers, execution timeout and job expiry.
- RunPod's default spend limit is $80/h [P](https://docs.runpod.io/accounts-billing/manage-accounts.md), or $1,920/day. Keep a small prepaid balance without auto-top-up. Modal's workspace budget is a hard monthly cap [P](https://modal.com/docs/guide/budgets).
- On dedicated GPUs, use DCGM-Exporter, Prometheus and Grafana. The business metric is cost per *accepted* output.

**Local RTX 4060 Ti 8 GB**

| Task | Expectation |
|---|---|
| FLUX.2 klein 4B; Z-Image-Turbo; SDXL | 6.7 s; 19.4 s; 20.6 s per 1024² image, on a 3060 limited to ~8 GB [S](https://insiderllm.com/guides/what-can-you-run-8gb-vram/) |
| FLUX.3 klein INT8 | ~20 s warm on a real 8 GB 3060 Ti; 32 GB RAM advised [S](https://computingforgeeks.com/?p=176991) |
| Wan 2.2 A14B FP8 | ~19 min per clip on this card [S](https://loomance.app/blog/wan-2-2-render-times-by-gpu): smoke tests only |
| LTX-2.5 | Below the official 32 GB minimum [P](https://ltx.io/blog/hardware-for-ai-video-models); 8 GB untested |
| Qwen3.5 9B, native vision | ~7 GB with 8K context [S](https://insiderllm.com/guides/what-can-you-run-8gb-vram/) |
| Training | Only 0.8B–2B VLM LoRA fits comfortably [U] |

- Run ComfyUI natively on Windows: its Dynamic VRAM feature is not planned for WSL [P](https://blog.comfy.org/p/dynamic-vram-in-comfyui-saving-local). Use WSL2 for vLLM, SGLang and container tests.
- WSL2 takes only half of host RAM by default, 16 GB here [P](https://learn.microsoft.com/en-us/windows/wsl/wsl-config). CUDA on WSL limits pinned memory and hides GPU utilisation queries [P](https://docs.nvidia.com/cuda/wsl-user-guide/index.html).
- 120 GB of disk holds about two video stacks: LTX-2.5 downloads 66 GiB [P](https://ltx.io/blog/hardware-for-ai-video-models), or ~40 GB in INT8 [S]; Wan FP8 takes about 34 GB [U].

## 6. Traps and myths

- **"Serverless is always cheaper."** RunPod's serverless PRO 6000 costs 37% more per hour than its pod.
- **"Always-on workers pay off at 25% utilisation."** RunPod says so, but its stated 21% discount [P](https://www.runpod.io/blog/cut-vllm-cold-starts-runpod-serverless) implies about 79% on price alone [U].
- **"The headline rate is the price."** Beam's $0.69 4090 is about $2.08 with 4 vCPU and 32 GiB [U].
- **"H100 is the safe choice."** Whisper costs $0.0071 per audio-hour on an A5000 and $0.066 on an H100 [P](https://www.runpod.io/articles/guides/best-gpu-for-whisper).
- **"Distillation is free."** It changes motion, so evaluate motion as well as frames.
- **"Spot from $0.79."** That is a floating floor. Use spot only for restartable jobs.
- **"I'll colocate a 5090."** The GeForce driver licence excludes data-centre deployment [P](https://www.nvidia.com/en-us/drivers/geforce-license/).
- **Tutorials using Hugging Face TGI.** It is in maintenance mode [S](https://huggingface.co/docs/text-generation-inference/index); use vLLM or SGLang.
- **ComfyUI partner nodes** call paid external APIs. Start production with `--disable-partner-nodes` [P](https://github.com/comfyanonymous/ComfyUI).
- **Cost-per-clip figures in older articles** use prices from before the autumn rises.

## 7. Could not verify

- LightWan's speed and quality outside the vendor's own table. Example A needs a one-day benchmark before it drives decisions.
- Whether an ad-creative tool "directly competes" with Lightricks: only Lightricks can answer.
- LTX-2.5 timings on PRO 6000 or H100, undistilled LTX timings on any card, and whether fal's output matches the INT8 build. File 05 cites ~99 s on a 4090 [S].
- System RAM on RunPod serverless 5090 workers (its pods list 35 GB [P](https://www.runpod.io/pricing)) and LightWan's RAM needs.
- Wan 4-step time on PRO 6000: my range scales the H200 time by conflicting benchmarks.
- VLM throughput on 4090 or 4060 Ti. The 2 images/s is an assumption; one source reports 3.8 on H100 and 2.1 on A100 for Qwen3-VL-8B [S](https://www.spheron.network/blog/deploy-vision-language-models-gpu-cloud/).
- Lip-sync cost: only LatentSync at ~5 s of compute per video second on A6000/A100 [S](https://dev.to/frankfu/deployment-tests-of-imtalker-and-latentsync-1lma).
- RunPod's network-volume price ($0.09 on the pricing page, $0.07 in docs), Community Cloud status and GPU availability per EU site.
- H100 market level: indices disagree, $2.66 [P](https://data.ornn.com/) against $3.21 [S](https://www.thundercompute.com/blog/ai-gpu-rental-market-trends).
- Scaleway, OVH and Koyeb prices (tracker only), credit eligibility from Ukraine, Vast Serverless cold starts, and Hetzner's Max-Q speed penalty.
- LMDeploy, TensorRT and Ray Serve guidance rests on general knowledge, not on tests.

## 8. Sources

Every link above was opened or found on 2026-12-28. Most load-bearing:

- **Primary:** [RunPod pricing](https://www.runpod.io/pricing), [RunPod video benchmark](https://www.runpod.io/articles/guides/best-gpu-for-ai-video), [Modal pricing](https://modal.com/pricing), [Nebius prices](https://nebius.com/prices), [Vast Serverless pricing](https://docs.vast.ai/serverless/pricing), [LightWan2.2](https://huggingface.co/lightx2v/LightWan2.2-A14B), [LTX licence](https://ltx.io/model/license), [H3 prices](https://runware.ai/minimax-h3), [fal Wan turbo](https://fal.ai/models/fal-ai/wan/v2.2-a14b/image-to-video/turbo/llms.txt), [Gemini pricing](https://aistudio.google.com/docs/pricing), [Nunchaku in Diffusers](https://huggingface.co/blog/nunchaku-diffusers).
- **Secondary:** [Jarvislabs](https://jarvislabs.ai/blog/wan-2-2-lightning-different-video) (Lightning, 100 clip pairs), [TokenWatt](https://www.tokenwatt.io/blog/rtx-pro-6000-blackwell-llm-video-benchmark.html) (PRO 6000 against H200), [LTX-2.5 on RTX 5090](https://dev.to/furkangozukara/ltx-25-in-comfyui-setup-vram-speed-audio-and-low-vram-runs-40ee) (one author, one PC), [Lyceum](https://lyceum.technology/magazine/running-wan-2-2-on-cloud-gpu-vram/) (official Wan times, relayed).
