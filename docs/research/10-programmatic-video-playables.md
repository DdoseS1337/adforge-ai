# Programmatic video, timeline editors, ad specs and playables

Checked 2026-12-28. **[P]** = primary page opened. **[S]** = secondary source, or an official page seen only as a search snippet. **[U]** = my inference or calculation. Pages were read through a summarising fetch tool, so re-read legal wording at the link before signing or buying.

## 1. Key findings

1. **Rendering is cheap, so do not build scene-level render caching first.** A 30-second 1080×1920 video costs about $0.01 on Lambda or on a CPU VM (section 2.4) [U]. Cache the generated assets of each scene (clip, voice, image) and re-render the whole video after an edit.
2. **Remotion's licence allows this SaaS and is free up to 3 people.** From 4 people: $0.01 per render with a $100 monthly minimum [P](https://www.remotion.dev/docs/license/pricing.md). SaaS customers need no licence. Using the `<Player>` counts as automation, but previews and stills are not billed renders [P](https://www.remotion.dev/docs/license/faq.md).
3. **HyperFrames (HeyGen) is now the serious open alternative.** It is Apache-2.0, HTML-based and has 115k stars [P](https://api.github.com/repos/heygen-com/hyperframes). It is also pre-1.0 and shipped four releases on 27 December alone [P](https://api.github.com/repos/heygen-com/hyperframes/releases?per_page=5).
4. **HyperFrames variables cannot change viewport, total duration or frame rate** [P](https://hyperframes.heygen.com/concepts/variables). Ratio and language variants therefore need HTML compiled per variant. Remotion's `calculateMetadata()` changes all three per render [P](https://www.remotion.dev/docs/calculate-metadata).
5. **Speed does not decide between them.** Published tests conflict: HyperFrames 1.30–1.75× faster [S](https://staffos.xyz/blog/hyperframes-vs-remotion-render-benchmark), Remotion 2.5–3× faster [S](https://nihardaily.com/posts/remotion-vs-hyperframes-we-timed-renders-and-priced-both), no clear winner [S](https://paulmill.com/en/blog/hyperframes-vs-remotion/).
6. **Browser rendering is not a parity path.** Remotion's client-side renderer is stable since 4.0.491 [P](https://www.remotion.dev/docs/client-side-rendering), but it redraws the layout on a canvas with a CSS subset, while the server screenshots real Chrome frames [P](https://www.remotion.dev/docs/client-side-rendering/limitations). Use the server for final files.
7. **GSAP is free but restricted.** Its licence bars use in "tools that allow users to build visual animations without code" that compete with Webflow [P](https://gsap.com/community/standard-license/). HyperFrames compositions default to GSAP timelines [P](https://raw.githubusercontent.com/heygen-com/hyperframes/main/README.md), so this matters for a visual editor.
8. **Ad specs moved a lot in 2026.** Meta now recommends 1440×2560 for vertical video [P](https://www.facebook.com/business/ads-guide/update/video/instagram-reels). ironSource Ads closed on 30 April and its exchange closes on 31 December 2026 [P](https://unity.com/products/ironsource-ads-sunset). Store specs as versioned data, not constants.
9. **Playables are for app installs.** Meta supports only the App Installs objective [P](https://developers.facebook.com/docs/app-ads/formats/playable-ad), and Google's HTML5 playables sit in App campaigns [P](https://support.google.com/google-ads/answer/9981650?hl=en). E-commerce ad history cannot validate them.
10. **Free-form LLM playables are not reliable yet.** In OCTAVE (180 HTML5 game tasks), systems met 33.2% of core requirements and the best stayed under 50% [P](https://arxiv.org/abs/2611.17681). In one single-author project, the best model passed all gates on 6 of 10 briefs; that tool lets the LLM fill only a validated config for hand-written templates [P](https://github.com/Phaldors/playable-ad-studio).
11. **Aim for one inline HTML file under 2 MB, plus a thin wrapper per network.** Meta caps `index.html` at 2 MB even inside a 5 MB ZIP [P](https://developers.facebook.com/docs/app-ads/formats/playable-ad).

## 2. Comparison tables

### 2.1 Composition engines

| Engine | Licence | Health | JSON-driven / browser preview | Verdict |
|---|---|---|---|---|
| **Remotion** 4.0.552 | Custom, source-available | 82k stars, released 28 Dec [P](https://api.github.com/repos/remotion-dev/remotion/releases?per_page=3) | Typed props; same React component in Player and server; official agent skills [P](https://www.remotion.dev/docs/ai/skills) | **Primary** |
| **HyperFrames** 0.10.79 | Apache-2.0 | Created March 2026, very fast churn | Declared variables, batch rows; preview and render share one runtime [P](https://hyperframes.heygen.com/concepts/determinism) | **Fallback**, and agent-written scenes |
| Revideo 0.11 | MIT | Last push July 2026 [P](https://api.github.com/repos/redotvideo/revideo); its maker's profile lists a team of 1 [P](https://www.ycombinator.com/companies/midrender) | React Player, parallel rendering | Avoid as a core |
| Motion Canvas | MIT | Last push July 2026 [P](https://api.github.com/repos/motion-canvas/motion-canvas) | Hand-authored animation | Not a fit |
| Twick | Custom | 551 stars | React editor SDK | Hosted/SaaS use needs a commercial agreement [P](https://raw.githubusercontent.com/ncounterspecialist/twick/main/LICENSE.md) |
| Diffusion Studio Core | MPL-2.0 | No push since Nov 2025 [P](https://api.github.com/repos/diffusionstudio/core) | WebCodecs engine in the browser | Stale |
| Etro | GPL-3.0 [P](https://api.github.com/repos/etro-js/etro) | Active | Browser library | Copyleft risk |
| MoviePy | MIT [P](https://api.github.com/repos/Zulko/moviepy) | Active | Python, no browser preview | Offline scripts only |
| Editly | MIT | No push since May 2025 [P](https://api.github.com/repos/mifi/editly) | Declarative spec, no preview | Stale |
| FFmpeg filtergraphs | LGPL; GPL with x264 [P](https://www.ffmpeg.org/legal.html) | Active | None | Use for mux, loudness, probing |
| MLT / GStreamer | LGPL [P](https://api.github.com/repos/mltframework/mlt) [P](https://gstreamer.freedesktop.org/documentation/frequently-asked-questions/licensing.html) | Active | None | No benefit here |
| Blender | GPL [U] | Active | None | 3D templates only |

**Agent-friendliness.** In one hands-on test, all six agent-built videos met the brief with either engine, and re-renders matched in all 1,800 frames. The author found that letting the agent render stills and correct them mattered more than the framework [S](https://paulmill.com/en/blog/hyperframes-vs-remotion/).

### 2.2 What Remotion costs

| Item | Price |
|---|---|
| Free licence | $0, up to 3 people, commercial use included [P](https://www.remotion.dev/docs/license/pricing.md) |
| Creators | $25 per seat per month |
| Automators (this SaaS) | $0.01 per render, $100/month minimum (10,000 renders) |
| Enterprise | from $500/month, includes Editor Starter |
| Timeline component | $300 once per project [P](https://www.remotion.dev/store/timeline?tab=license) |
| Editor Starter | $600 once [P](https://www.remotion.dev/store/editor-starter?tab=license) |

Version 5.0 is **not released** [P](https://www.remotion.dev/docs/5-0-migration). Its licence will count founders, contractors and freelancers in headcount and make usage reporting mandatory for Automators; staying on 4.0 avoids this [P](https://www.remotion.dev/docs/license/5-0-changes.md). End users may edit code your service generated but may not upload their own Remotion code [P](https://www.remotion.dev/docs/license/faq.md).

**Rendering options** [P](https://www.remotion.dev/docs/compare-ssr): Lambda is the most mature and is recommended "for most people". Self-hosted Node/Docker has the cheapest compute, but you own the queue. Cloud Run support is alpha. Vercel Sandbox is new. Lambda allows up to 10 GB RAM, 15 minutes and 1,000 concurrent executions by default [P](https://www.remotion.dev/docs/lambda/limits).

### 2.3 Hosted template APIs, price per rendered minute

| Service | Price per minute | Notes |
|---|---|---|
| Shotstack | $0.20 pay-as-you-go, $0.05 at $499/month [P](https://shotstack.io/pricing/) | White-label editor, PolyForm Shield licence |
| JSON2Video | $0.25 Professional, $0.20 Startup [P](https://json2video.com/pricing/) | Same price for 4K |
| Creatomate | ≈$0.40 at 1080×1920, 30 fps on Growth [U] | 1 credit = 100M pixels [P](https://creatomate.com/docs/account/how-are-credits-calculated); [plans](https://creatomate.com/pricing); advertised volumes assume 720p, 25 fps |
| Cloudinary | ≈$0.11 on Plus ([plans](https://cloudinary.com/pricing)), before storage and bandwidth [U] | 4 transformations per HD second [P](https://cloudinary.com/documentation/transformation_counts) |
| Plainly | $1.38 to $1.08 [P](https://www.plainlyvideos.com/pricing) | Needs After Effects templates |
| Bannerbear | $5.88 Automate, $1.79 Scale [U] | 2 credits per second [P](https://www.bannerbear.com/pricing/) |

### 2.4 Render cost: 30 s, 1080×1920, 30 fps (900 frames)

| Route | One video | 100 variants | Assumption |
|---|---|---|---|
| Remotion Lambda | $0.007–0.013 | $0.7–1.3 | Official examples scaled by frame count [P](https://www.remotion.dev/docs/lambda/cost-example); simple scenes, resolution not stated |
| 8-vCPU VM, Remotion | €0.0066 (125 s) | €0.66, 3.5 h on one VM | 7.2 fps with x264 medium [S](https://staffos.xyz/blog/hyperframes-vs-remotion-render-benchmark); €0.1891/h [P](https://www.hetzner.com/cloud/general-purpose) |
| 8-vCPU VM, HyperFrames | €0.0046 (87 s) | €0.46, 2.4 h on one VM | 10.3 fps, same test |
| GPU (AWS g6.xlarge) | ≥$0.023 | ≥$2.3 | $0.805/h [S](https://instances.vantage.sh/aws/ec2/g6.xlarge); generously assumes 8-vCPU speed plus 19% |
| Shotstack / JSON2Video / Creatomate | $0.03–0.10 / $0.12 / $0.21 | $2.5–10 / $12.5 / $20.5 | Plan prices above |

All results are [U]. They exclude storage, egress and the Remotion fee.

- **Lambda beats an always-on VM at low volume.** That VM costs €118/month, which equals roughly 9,000–18,000 simple Lambda renders (ignoring EUR/USD).
- **NVENC has limited upside** [U]. In one test, moving x264 from medium to ultrafast sped Remotion up only 18–19%, which suggests that frame capture dominates. HyperFrames gained 42% from its draft preset, which also lowers capture quality [S](https://staffos.xyz/blog/hyperframes-vs-remotion-render-benchmark). Expect a GPU to pay off mainly for WebGL/3D scenes.
- **1440×2560 has 1.78× the pixels**, so expect cost to rise towards that ratio.

### 2.5 Editor building blocks

| Block | Status | Use |
|---|---|---|
| react-timeline-editor | MIT, pushed Dec 2026 [P](https://api.github.com/repos/xzdarcy/react-timeline-editor) | Timeline UI |
| dnd-timeline | MIT, headless [P](https://api.github.com/repos/samuelarbibe/dnd-timeline) | Custom timeline UI |
| Remotion Editor Starter | React 19, Tailwind, React Router 7 [P](https://www.remotion.dev/docs/editor-starter/faq) | Fastest full editor |
| HyperFrames Studio | "Building blocks, not a drop-in embedded editor" [P](https://hyperframes.heygen.com/packages/studio) | Later |
| OpenCut | MIT, but mid-rewrite with only a planned Editor API [P](https://raw.githubusercontent.com/OpenCut-app/OpenCut/main/README.md); the classic repo is archived | Read, do not depend on |
| Mediabunny 1.66.8 | MPL-2.0 [P](https://registry.npmjs.org/mediabunny/latest) | WebCodecs trim, convert, probe |
| OpenTimelineIO | Apache-2.0, C++ and Python only [P](https://github.com/AcademySoftwareFoundation/OpenTimelineIO) | Export to pro editors, never the internal format |
| dotLottie web / Rive | MIT player [P](https://registry.npmjs.org/@lottiefiles/dotlottie-web/latest) / MIT runtime; free Rive exports carry a splash screen [P](https://rive.app/pricing) | Brand animation |
| anime.js 5 | MIT [P](https://registry.npmjs.org/animejs/latest) | GSAP substitute |
| theatre.js | Apache-2.0, no push since Aug 2024 [P](https://api.github.com/repos/theatre-js/theatre) | Avoid |

**Effort.** I found no independent measurement. A real timeline (snapping, trimming, undo, waveforms, multi-track audio, persistence) is the largest UI item here; OpenCut, with 101k stars, is on its second ground-up build. The cheaper option is a **scene-card editor**: an ordered list of cards with text, asset, voice line, lock and "regenerate" controls beside a Player that seeks to the selected scene. Duration follows the voice track, and each edit is a JSON patch, which gives undo and version history almost for free [U].

### 2.6 Captions

- **Align, do not transcribe.** The script is already known, so use forced alignment. ElevenLabs supports Ukrainian [P](https://elevenlabs.io/docs/capabilities/forced-alignment), and WhisperX ships default Ukrainian and Russian aligners [P](https://raw.githubusercontent.com/m-bain/whisperX/main/whisperx/alignment.py).
- **Group words** with `@remotion/captions`, which is MIT [P](https://registry.npmjs.org/@remotion/captions/latest) and returns pages with per-word start and end times [P](https://www.remotion.dev/docs/captions/create-tiktok-style-captions).
- **Render captions as HTML**, so preview and output match. Keep ASS/libass (ISC [P](https://github.com/libass/libass)) for burning subtitles into finished video.
- **Cyrillic fonts.** The usual web-font `cyrillic` subset covers є, і, ї, ґ, but the ₴ sign sits in `cyrillic-ext` [P](https://cdn.jsdelivr.net/npm/@fontsource/montserrat/unicode.json). Load both and test glyph coverage before rendering.
- **Reading speed.** Netflix's Ukrainian guide allows 42 characters per line, 2 lines and 17 characters per second for adults [P](https://partnerhelp.netflixstudios.com/hc/en-us/articles/115002229068-Ukrainian-Timed-Text-Style-Guide), with at least 20 frames per caption [P](https://partnerhelp.netflixstudios.com/hc/en-us/articles/360051554394-Timed-Text-Style-Guide-Subtitle-Timing-Guidelines). Vertical ads need much shorter lines [U].

### 2.7 Platform specs

| Placement | Ratio, recommended size | Length | File | Safe zone and text |
|---|---|---|---|---|
| Instagram Reels [P](https://www.facebook.com/business/ads-guide/update/video/instagram-reels) | 9:16, 1440×2560 | ≤15 min | MP4/MOV, H.264, AAC ≥128 kbps, ≤4 GB | Keep clear: top 14%, bottom 35%, sides 6%; primary text 44 |
| Instagram Stories [P](https://www.facebook.com/business/ads-guide/update/video/instagram-story) | 9:16, 1440×2560 | ≤60 min; ≤16 s plays unsplit | Same, plus GIF | Same margins; text 125 |
| Facebook Feed [P](https://www.facebook.com/business/ads-guide/update/video/facebook-feed) | 4:5, 1440×1800 | ≤241 min | Same as Stories | Text 50–150, headline 27 |
| TikTok in-feed [P](https://ads.tiktok.com/help/article/video-ads-specifications) | 9:16 ≥540×960; also 1:1, 16:9 | ≤10 min | MP4/MOV and others, ≥516 kbps, ≤500 MB | Overlay files vary with caption length; caption ≤100 characters advised in the reservation spec [P](https://ads.tiktok.com/help/article/tiktok-reservation-in-feed-ads-reach-frequency?lang=en) |
| YouTube [P](https://support.google.com/google-ads/answer/17091270?hl=en) | Shorts 1080×1920; in-stream 1920×1080 | Shorts 6–60 s; skippable 15 s; bumper 6 s (reach campaigns) | MPEG-2/4, ≤256 GB | PNG overlay templates [P](https://support.google.com/google-ads/answer/13547298?hl=en) |
| Demand Gen [P](https://support.google.com/google-ads/answer/17091672?hl=en) | 16:9, 1:1, 9:16 or 4:5 | 10–60 s | As YouTube | Headline 40, description 90 |
| Performance Max [P](https://support.google.com/google-ads/answer/17091269?hl=en) | Images 1200×628, 1200×1200, 960×1200; logo 1200×1200 | Video ≥10 s | JPG/PNG ≤5 MB | Headline 30, long headline 90, description 90 |
| AppLovin [P](https://support.applovin.com/en/growth/promoting-your-apps/creatives/best-practices-and-guidelines) | 9:16 | ≤60 s | MP4/MOV ≤1 GB | Not stated |
| Unity [P](https://docs.unity.com/en-us/user-acquisition/creatives/specifications/video.md) | 9:16 and 16:9 | ≤60 s (over 30 s is beta) | H.264 MP4, 10 MB advised, ≤100 MB | Overlay guides; end card required |

**One master for all vertical video placements** [U]: 1080×1920, H.264 MP4, constant 30 fps, stereo AAC ≥128 kbps, 10–60 s, under 100 MB, key content clear of the top 14%, bottom 35% and 6% sides. Check TikTok's own overlay separately. Google App campaigns need the video on YouTube first [P](https://support.google.com/google-ads/answer/17091671?hl=en).

**Loudness.** None of these spec pages gave a loudness target. −14 LUFS is a third-party convention; use it as a house default, not as a platform rule [U].

**Change rate.** Meta merged Stories and Reels margins in March 2026 [S](https://billo.app/blog/meta-ads-safe-zones). TikTok's playable page was updated in September and Unity's in October. Store each rule with `source_url` and `verified_at`, and re-check quarterly [U].

### 2.8 Playable specs

| Network | Package and limit | Store call | Orientation | Notes |
|---|---|---|---|---|
| Meta [P](https://developers.facebook.com/docs/app-ads/formats/playable-ad) | HTML ≤2 MB, or ZIP ≤5 MB with `index.html` ≤2 MB and under 100 files | `FbPlayableAd.onCTAClick()` | Not stated | JS redirects rejected; Playable Preview tool [S](https://developers.facebook.com/blog/post/2019/08/22/introducing-playable-preview-tool-to-validate-playable-assets/) |
| Google App campaigns [P](https://support.google.com/google-ads/answer/9981650?hl=en) | ZIP ≤5 MB, ≤512 files | `ExitApi.exit()` | `ad.orientation` meta tag | No sound before interaction; external files only from Google-hosted Fonts, jQuery, GSAP, CreateJS |
| AppLovin [P](https://support.applovin.com/en/growth/promoting-your-apps/creatives/best-practices-and-guidelines) | One HTML ≤5 MB | MRAID 2.0, `mraid.open()` | Both | No external resources; no store on first tap; preview page |
| Unity [P](https://docs.unity.com/en-us/user-acquisition/creatives/specifications/playable.md) | One `index.html` <5 MB | MRAID 3.0, `mraid.open()` after gameplay | Both, one responsive build | No network requests; no self-fired attribution |
| TikTok [P](https://ads.tiktok.com/help/article/playable-ads?lang=en) | ZIP <5 MB with `index.html` and `config.json` | `window.openAppStore()` | Set in `config.json` | `mraid.js` and HTTP requests banned |
| Mintegral | ≤5 MB. Help centre says one HTML [P](https://helpcenter.mintegral.com/en/docs/asset-specs); its test tool reportedly takes only a ZIP [S](https://admiral.media/playable-ads/mintegral/) | `window.install()`, `gameReady()`, `gameEnd()` [S](https://admiral.media/playable-ads/mintegral/) | Either | Own test page |
| Moloco [S](https://help.moloco.com/hc/en-us/articles/24124525963799-Playable-and-Interactive-End-Card-IEC-creative-guide) | One HTML <5 MB, not zipped | `FbPlayableAd.onCTAClick()` | Both | `mraid.js` and XHR banned |
| ironSource | Closed | – | – | Drop from scope |

**Test tools.** AppLovin, Meta and Mintegral offer preview or test pages. Google has an HTML5 Validator page, though it does not state its scope [P](https://h5validator.appspot.com/adwords/asset). The TikTok and Unity pages name no tool; TikTok notes that previews cannot test the store jump.

**Engine size against the 2 MB cap** (raw minified; uploads are not gzipped [U]):

| Engine | Size | Fit |
|---|---|---|
| Canvas/DOM + GSAP 3.15.1 | 73 KB [P](https://data.jsdelivr.com/v1/packages/npm/gsap@3.15.1?structure=flat) | Best default |
| PixiJS 8.24 (MIT) | 920 KB [P](https://data.jsdelivr.com/v1/packages/npm/pixi.js@8.24.0?structure=flat) | Sprite-heavy scenes, tree-shaken |
| Phaser 4 (MIT) | 1.38 MB for 4.2.1 [P](https://data.jsdelivr.com/v1/packages/npm/phaser@4.2.1?structure=flat) | Mini-games; about two thirds of Meta's cap |
| Three.js r188 (MIT) | 2.18 MB unminified [P](https://data.jsdelivr.com/v1/packages/npm/three@0.188.0?structure=flat) | 3D only, tree-shaken |
| PlayCanvas (MIT), Cocos | Not verified | Only with prior experience |

**How vendors work.** Sett describes one agentic system with human QA before shipping [P](https://www.sett.ai/content/playable-factory-alternatives/). Playturbo starts from shared templates, and Luna converts Unity projects ($15K/month Pro) [S](https://www.genielabs.tech/compare/ai-playable-ad-tools). Playable Factory calls AI generators "template-level" [P](https://playablefactory.com/learn/playable-ad-studio-vs-ai-generator). Reforged Labs announced its wind-down in August 2026; its CEO said "The gap we were selling into is closing" [P](https://www.pocketgamer.biz/reforged-labs-shuts-down-as-ceo-says-ai-is-closing-its-market-opportunity/).

### 2.9 Render QA

1. **Before render:** validate the spec, asset availability, glyph coverage and reading speed.
2. **DOM audit at sampled times:** overflow, contrast, safe zones. HyperFrames `check` already covers WCAG AA contrast, overflow, occlusion and TikTok/Reels/Shorts zones [P](https://hyperframes.heygen.com/packages/cli). For Remotion, build the same with Playwright.
3. **Golden frames:** 3–5 stills per template, ratio and longest language. Playwright compares with pixelmatch and warns that results vary by OS, browser and hardware [P](https://playwright.dev/docs/test-snapshots), so run in one pinned Docker image.
4. **After encode:** check duration, codec, size, loudness and black frames, plus SSIM against a reference to catch encoder problems.

## 3. Recommendations

**Primary: Remotion 4.0.x. Fallback: HyperFrames.** Remotion fits a React/TypeScript engineer: one component serves preview and server, ratio and voice-driven duration change per render, Lambda is mature, and the licence costs nothing until the fourth person. HyperFrames wins on licence, built-in QA and agent authoring, but its churn is a maintenance burden for one developer. My confidence is moderate, so test three scenes × two ratios × two languages in both first. Switch if licence terms worsen or agents must write scenes freely.

| Tier | Build | Alternative, and why not first |
|---|---|---|
| **MVP** | Versioned `CreativeSpec` with a pure function that resolves timing and layout per ratio and language; 6–8 scene templates; Player preview; scene-card editor; aligned HTML captions; local Docker rendering in development, Lambda when hosted; platform-rule registry; QA steps 1–3 | Shotstack: no render infrastructure, but its JSON becomes your format |
| **Advanced** | Hook × language × ratio matrix; hourly VMs once volume passes break-even; bought Timeline or Editor Starter; Lottie; 1440p masters; OTIO export; HyperFrames adapter for agent-written scenes in a sandbox without network | Building a timeline from scratch: highest effort, least differentiation |
| **Research Lab** | Playables: 2–3 hand-written mechanics plus validated config; wrappers for AppLovin, Unity and Meta first; Playwright gates; free-form LLM code only as a measured experiment; GPU rendering for WebGL | Phaser for everything: uses most of Meta's size budget |

For wrappers, evaluate `@smoud/playable-scripts`, whose README lists 21 networks [P](https://unpkg.com/@smoud/playable-scripts@1.2.9/README.md); it is MIT but small, with 64 stars [P](https://api.github.com/repos/smoudjs/playable-scripts). Playwright gates should stub each store bridge and assert: zero network requests, no store call on first tap, a reachable CTA, both orientations, and file size.

**What the `CreativeSpec` should carry** [U]:

- `schemaVersion`, brand-kit version and platform-profile version.
- Stable scene ids. Regenerating one scene then replaces one asset reference and nothing else.
- Asset references by content hash, with prompt, model and cost attached.
- Semantic layout (slots, anchors, priorities), never pixel coordinates, so four ratios come from one spec.
- Duration rules ("follow voice", "fixed", "min/max"), because each language changes the length.
- Animation preset names, not engine code. This keeps the renderer replaceable.
- On each render record: engine, Chromium, font and FFmpeg versions, for reproducibility.

**Build order** (relative size, [U]):

1. Spec and timing resolver (M)
2. One template family in 9:16 and 4:5 (M)
3. Captions (S)
4. Render queue with cost logging (S)
5. QA gates (M)
6. Scene-card editor (M)
7. Variant matrix (S)
8. Platform export profiles (S)
9. Bought timeline (L)
10. Playables (XL)

## 4. Traps and myths

- **"Remotion is open source."** It is source-available under its own licence.
- **"The Timeline and Editor Starter are safe to embed."** You may make the Timeline available to end users, yet its licence names "embedding the Timeline in a video editor that is sold" as disallowed [P](https://www.remotion.dev/store/timeline?tab=license). The Editor Starter has similar wording [P](https://www.remotion.dev/store/editor-starter?tab=license). Get written confirmation before paying.
- **"The Player reads `calculateMetadata()`."** It does not [P](https://www.remotion.dev/docs/calculate-metadata). Compute duration and size in a shared function and pass them in.
- **"A GPU fixes slow renders."** Lambda has no GPU, headless Chrome disables it by default [P](https://www.remotion.dev/docs/gpu), and Remotion cannot combine NVENC with CRF [P](https://www.remotion.dev/docs/hardware-acceleration).
- **Remotion's default quality.** One test found that JPEG frames and BT.601 colour softened lines and shifted colours [S](https://paulmill.com/en/blog/hyperframes-vs-remotion/). Set PNG frames and `bt709` explicitly.
- **"One playable file fits every network."** AppLovin and Unity require MRAID; TikTok and Moloco ban `mraid.js`.
- **Gzip figures mislead.** Phaser is 345 KB gzipped but 1.38 MB in the upload, and base64 adds about a third to assets.
- **Untrusted HTML.** HyperFrames' Docker mode can reach local and internet hosts unless restricted [P](https://hyperframes.heygen.com/packages/cli). Its player offers an opaque-origin sandbox [P](https://hyperframes.heygen.com/packages/player).
- **Telemetry.** Remotion's browser rendering always reports the user's IP and domain, kept indefinitely [P](https://www.remotion.dev/docs/license/telemetry). HyperFrames sends usage data by default [S](https://paulmill.com/en/blog/hyperframes-vs-remotion/). Cover both in the privacy notice.
- **Invented gameplay.** On 4 November 2026 the UK ASA upheld, fully or partly, four complaints about misleading game ads; a disclaimer did not rescue King's [S](https://www.lexisnexis.co.uk/legal/news/asa-rulings-4-november-2026).

## 5. Could not verify

- Whether Remotion's Timeline or Editor Starter may be embedded in a paid SaaS, and whether GSAP's clause covers an ad-video editor. Both need written answers from the vendors. Remotion's store says the Editor Starter is bought once per project, while its FAQ says one purchase can be used indefinitely.
- Moloco's guide (HTTP 403; read only as a search snippet, and one GitHub list contradicts it with MRAID 2.0). Meta's help pages on playables and safe zones, and Mintegral's testing guideline, returned titles only.
- Meta's orientation and XHR rules for playables.
- Official loudness targets for any network, and TikTok safe-zone margins as numbers.
- HyperFrames Lambda cost, and real Lambda cost for video-heavy scenes. Measure both.
- Minified sizes of Three.js, PlayCanvas and Cocos.
- Independent effort data for timeline editors.
- Public data comparing AI-built and human-built playables; Admiral Media found none [S](https://admiral.media/playable-ads/ai/).
- Blender's licence page (HTTP 403) and Motion Canvas headless rendering.

## 6. Sources

Claims are linked inline, or by a link in the same table row. The most important pages to re-check:

- **Remotion:** [pricing](https://www.remotion.dev/docs/license/pricing.md), [licence FAQ](https://www.remotion.dev/docs/license/faq.md), [terms](https://www.remotion.dev/docs/license/terms), [5.0 changes](https://www.remotion.dev/docs/license/5-0-changes.md), [rendering options](https://www.remotion.dev/docs/compare-ssr), [Lambda costs](https://www.remotion.dev/docs/lambda/cost-example)
- **HyperFrames:** [repository](https://github.com/heygen-com/hyperframes), [comparison with Remotion](https://hyperframes.heygen.com/guides/hyperframes-vs-remotion), [variables](https://hyperframes.heygen.com/concepts/variables), [CLI](https://hyperframes.heygen.com/packages/cli)
- **Licences:** [GSAP](https://gsap.com/community/standard-license/), [FFmpeg](https://www.ffmpeg.org/legal.html), [Twick](https://raw.githubusercontent.com/ncounterspecialist/twick/main/LICENSE.md)
- **Specs:** [Meta Ads Guide](https://www.facebook.com/business/ads-guide/update/video/instagram-reels), [TikTok video](https://ads.tiktok.com/help/article/video-ads-specifications), [Google video](https://support.google.com/google-ads/answer/17091270?hl=en), [Unity playables](https://docs.unity.com/en-us/user-acquisition/creatives/specifications/playable.md), [AppLovin](https://support.applovin.com/en/growth/promoting-your-apps/creatives/best-practices-and-guidelines), [Google playables](https://support.google.com/google-ads/answer/9981650?hl=en), [playable comparison](https://admiral.media/playable-ads/specs/?format=markdown)
- **Evidence on AI playables:** [OCTAVE](https://arxiv.org/abs/2611.17681), [Spec2Game](https://arxiv.org/abs/2610.04253), [Playable Ad Studio](https://github.com/Phaldors/playable-ad-studio)
