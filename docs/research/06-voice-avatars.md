# 06 — Voice, speech recognition, dubbing and avatars

*Checked 2026-12-28. **[P]** = primary page, paper or repository I opened; **[S]** = secondary source or search extract; **[U]** = my own inference or arithmetic. Most pages were read through a summarising fetch tool, so re-read licence wording before relying on it. I ran no model and listened to no audio. WER = word error rate. Not legal advice.*

## 1. Key findings

1. **Wrong word stress is the main quality risk for Ukrainian voice-over, and I found no vendor that publishes a score for it.** In a 2025 benchmark the best automatic stress tagger got 92.5% of words right but only 52.0% of whole sentences [[P]](https://aclanthology.org/2025.unlp-1.11.pdf). WER hides the problem, because a recogniser usually writes the same word whichever syllable is stressed [U]. Plan a stress step: automatic marks, a per-tenant dictionary, then a human listen.
2. **Choose a Ukrainian voice by whether you can correct it.** Respeecher documents Ukrainian stress marks [[P]](https://space.respeecher.com/docs/space/tts-input-tips.md). ElevenLabs v4 obeyed a combining accent (U+0301) on all 8 marked words in four of five voices, in one person's small test [[P]](https://github.com/krambertech/lymi/pull/864). Google's Chirp 3 HD excludes Ukrainian from custom pronunciations [[P]](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd).
3. **OpenAI is retiring its text-to-speech and Whisper models within weeks.** `tts-1`, `tts-1-hd` and `gpt-4o-mini-tts` stop on 6 January 2027; `whisper-1` and the `gpt-4o-transcribe` family stop on 26 February. The suggested voice replacement is a realtime model that may not read a script word for word [[P]](https://developers.openai.com/api/docs/deprecations). Put every speech provider behind an adapter that declares its capabilities: stress markup, timestamps, speed control, billing unit.
4. **Kokoro and most popular open TTS models do not support Ukrainian, but permissive ones that do now exist.** ZONOS3-Mini (Apache-2.0, November 2026) scored 6.3–7.0% Ukrainian WER in its authors' test, where human recordings scored 6.3% [[P]](https://arxiv.org/pdf/2611.16525). A third party measured 3.3 GB of VRAM [[S]](https://www.stork.ai/blog/voxcpm2-vs-zonos3-mini-open-tts-benchmark.md), so it should fit an 8 GB card [U].
5. **Transcription is cheap; mixed-language speech is the hard part.** Hosted Ukrainian transcription costs $0.10–0.27 per hour. On clips with an English sentence between Ukrainian ones, Whisper large-v3 had 43.2% WER and a Ukrainian fine-tune of Parakeet had 12.1% (its author's figures) [[P]](https://huggingface.co/ihnatov-yuri/parakeet-tdt-0.6b-v3-uk). I found no published score for mixed Ukrainian–Russian speech, so you need your own test set.
6. **Do not denoise before transcribing by default.** Speech enhancement made recognition worse in all 40 configurations of one study (medical speech, one enhancement model) [[P]](https://arxiv.org/abs/2512.17562). Use music separation as a second attempt, not a first step.
7. **Avatar seconds cost far more than voice seconds.** Thirty seconds of voice costs about $0.01–0.05 per take; most avatar options cost $0.50–4.00 for the same length (section 2.5). Approve script and voice first, and render the avatar last.
8. **LiveAvatar and FlashHead are built for live streaming, which ads do not need.** For offline ads use InfiniteTalk, LongCat-Video-Avatar 1.6 or a hosted model. LivePortrait is driven by video, not audio (section 2.3).
9. **A permissive repository licence does not clear a lip-sync pipeline.** LatentSync is Apache-2.0, but its face detector imports InsightFace [[P]](https://raw.githubusercontent.com/bytedance/LatentSync/main/latentsync/utils/face_detector.py), whose pretrained models are for non-commercial research only [[P]](https://github.com/deepinsight/insightface).
10. **Vendor content rules can block a tenant.** Synthesia bars stock avatars from paid social ads without its written consent [[P]](https://www.synthesia.io/legal/acceptable-use-policy). HeyGen prohibits promoting weapons or ammunition [[P]](https://www.heygen.com/moderation-policy), and ElevenLabs bans "developing, facilitating, acquiring, or procuring weapons" [[P]](https://elevenlabs.io/use-policy). Both matter for defence-adjacent tenants.
11. **Hosted dubbing covers Ukrainian, but short ads are better served by your own audio-first pipeline.** You need line-by-line control of wording, length and stress; ElevenLabs, for example, reserves transcript editing by API for Enterprise (section 2.4).
12. **Disclosure duties already apply** in the EU and New York and on TikTok, whose mandatory AI label covers audio too (section 2.7). Store consent and disclosure as data, not as a settings page.

## 2. Comparison tables

ElevenLabs prices come from its API price page [[P]](https://elevenlabs.io/pricing/api) and Azure prices from Microsoft's retail price API [[P]](https://prices.azure.com/api/retail/prices). A claim without its own mark uses the source already linked in that row or section.

### 2.1 Text-to-speech

**Hosted**

| Option | Ukrainian | Stress control | Cloning | Price per 1M characters |
|---|---|---|---|---|
| ElevenLabs v4 | Yes [[P]](https://elevenlabs.io/docs/overview/models) | U+0301 (small test above); IPA between slashes [[P]](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices) | Instant and professional [[P]](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4) | $80; Flash v2.5 $40 |
| Respeecher `ua-rt` | Yes, dedicated model [[P]](https://space.respeecher.com/docs/space/models-and-languages.md) | `<stress>`, `+` or U+0301 | Licensed library voices | ≈$33 [[P]](https://www.respeecher.com/api) |
| Azure neural | Yes, two standard voices, no HD [[P]](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support) | Not verified | Personal voice | $15; personal $24 |
| Google Chirp 3 HD | Yes [[P]](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd) | Pace and pauses only | Instant Custom Voice, $60 (Ukrainian not checked) | $30 [[P]](https://cloud.google.com/text-to-speech/pricing) |
| Gemini 3.8 TTS | **Not listed** [[P]](https://aistudio.google.com/docs/speech-generation); Cloud docs list it for 2.5 [[P]](https://docs.cloud.google.com/text-to-speech/docs/gemini-tts) | Prompt only [U] | Consent recording required | ≈$0.027/min from 1 Jan 2027 [U] |
| MiniMax 2.8 | Yes [[P]](https://platform.minimax.io/docs/api-reference/speech-t2a-http) | IPA dictionary | $1.50 per voice | HD $100, Turbo $60 [[P]](https://platform.minimax.io/docs/guides/pricing-speech) |
| Cartesia Sonic 3.6 | Yes [[P]](https://docs.cartesia.ai/build-with-cartesia/tts-models/latest) | Not verified | From Pro plan | ≈$37–50 [[P]](https://cartesia.ai/pricing) |
| Inworld TTS-2 | Yes, second quality tier [[P]](https://docs.inworld.ai/tts/capabilities/multilingual.md) | Not verified | Not checked | ≈$25 [[S]](https://www.inworld.ai/pricing) |
| Soniox | Yes [[P]](https://soniox.com/text-to-speech/ukrainian) | Not mentioned | Yes | $0.70/hour, ≈$12 [U] |
| Fish Audio `s3-pro` | Not named in docs | Not verified | Yes | $15 per 1M **bytes** [[P]](https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits), ≈$30 for Cyrillic [U] |

- **Commercial rights.** ElevenLabs needs a paid plan [[P]](https://elevenlabs.io/docs/overview/capabilities/text-to-speech). Respeecher's FAQ grants commercial use of "conversions" on paid plans but does not mention its API output [[P]](https://www.respeecher.com/faq); get that in writing.
- **Timestamps.** ElevenLabs returns character times, though the page does not name v4 [[P]](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps); MiniMax returns word times. Running forced alignment on every take gives one format for all vendors.
- **Hume** ended TTS access on 13 November 2026 [[S]](https://dev.hume.ai/docs/text-to-speech-tts/faq).

**Open weights**

| Model | Ukrainian evidence | Licence and cloning | VRAM and speed |
|---|---|---|---|
| ZONOS3-Mini | Listed; no Ukrainian text normaliser [[P]](https://huggingface.co/Zyphra/ZONOS3-Mini). 6.3–7.0% WER, scored by a recogniser that does not list Ukrainian | Apache-2.0; clones | 3.3 GB [S]; quantised files 0.66–1.03 GB [[P]](https://arxiv.org/pdf/2611.16525) |
| dots.tts | 1.3–1.7% WER on another test; no `uk` tag documented | Apache-2.0; clones | 5.3–7.9 GB peak for clips under 41 s [[P]](https://github.com/rednote-hilab/dots.tts) |
| mova-tts | Built for Ukrainian; automatic stress plus `+` override; 9.8% WER | Apache-2.0; clones from 5–10 s; training-audio rights undisclosed | 0.6–0.8 GB quantised; 10× real time on a 4090 [[P]](https://github.com/MykhailoMS/mova-tts) |
| HolosTTS | Built for Ukrainian | MIT, but preset voices were taken without owners' consent, so use only your own [[P]](https://huggingface.co/patriotyk/HolosTTS) | Over 200× real time on a 3090 |
| Piper `serhiy-high` | Honours U+0301 [[P]](https://huggingface.co/dmytro-m/uk_UA-serhiy-high) | Apache-2.0 weights, GPL engine; no cloning | Light; good for tests [U] |
| Fish Drama 3 | Best Ukrainian WER in the ZONOS3 paper, 4.9% | Free commercial use only under $500k revenue, and **no hosted service** [[P]](https://huggingface.co/fishaudio/drama-3/blob/main/LICENSE) | 35B parameters |

- **Ukrainian, but non-commercial weights:** Fish S2 Pro [[P]](https://huggingface.co/fishaudio/s2-pro), Higgs TTS 3 [[P]](https://huggingface.co/bosonai/higgs-tts-3-4b), OmniVoice [[P]](https://huggingface.co/k2-fsa/OmniVoice).
- **No official Ukrainian:** Kokoro-82M [[P]](https://huggingface.co/hexgrad/Kokoro-82M/raw/main/VOICES.md), Qwen3-TTS [[P]](https://github.com/QwenLM/Qwen3-TTS), Chatterbox Multilingual [[P]](https://huggingface.co/ResembleAI/chatterbox), CosyVoice 3 [[P]](https://github.com/FunAudioLLM/CosyVoice), XTTS-v2 [[P]](https://huggingface.co/coqui/XTTS-v2), F5-TTS (also non-commercial weights) [[P]](https://github.com/SWivid/F5-TTS), IndexTTS-2.5 [[P]](https://huggingface.co/IndexTeam/IndexTTS-2.5), VibeVoice [[P]](https://huggingface.co/microsoft/VibeVoice-1.5B), VoxCPM2 [[P]](https://github.com/OpenBMB/VoxCPM).
- **Cross-vendor Ukrainian WER** on the MiniMax test set: ElevenLabs Multilingual v2 1.0%, MiniMax 1.1%, dots.tts 1.3–1.7%, Fish S2 2.3%, VoxCPM2 6.3% [[P]](https://arxiv.org/html/2606.07080v1). In the ZONOS3 paper VoxCPM2 scores 13–15%, so compare only within one test.
- **Stress tools:** `ukrainian-word-stress`, MIT, 2.9M word forms [[P]](https://github.com/lang-uk/ukrainian-word-stress); `naholos`, Apache-2.0 weights, 93.5% of words in literary text but 75.5% of ambiguous words (author's figures) [[P]](https://huggingface.co/Mikhailo/naholos-tagger); `lilstressor-uk`, 5–9 ms on CPU [[P]](https://github.com/skypro1111/lilstressor-uk).

### 2.2 Speech recognition

| Option | Ukrainian and mixing | Ukrainian accuracy evidence | Output | Licence | Price or memory |
|---|---|---|---|---|---|
| MAI-Transcribe-2.5 (Azure, preview) | uk, ru, en, pl, de, es; switches mid-sentence, but names only Hinglish and Spanglish [[P]](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/mai-transcribe) | None; 4.5% average over 64 languages, vendor test | Word times, speakers, verbatim mode | Hosted | $0.10/h [[P]](https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/mai-transcribe-2-5-1-on-multilingual-accuracy-and-speed-at-0-10-per-hour-of-audi/4578746) |
| ElevenLabs Scribe v3 | uk, ru, en, pl confirmed; accepts secondary languages [[P]](https://elevenlabs.io/docs/overview/capabilities/speech-to-text) | "≤5% WER" tier, vendor claim for v2 | Word times, 32 speakers, sound events | Hosted | $0.20/h |
| gemini-transcribe-1 | uk-UA; code-switching [[P]](https://aistudio.google.com/docs/transcribe) | None found | Word times, reported late [[S]](https://www.neoteo.com/en/lattifai-reports-late-word-timestamps-in-gemini-transcribe-1-tests) | Hosted | ≈$0.19/h |
| Soniox | Yes | None (see traps) | Speakers, language ID | Hosted | $0.10/h [[P]](https://soniox.com/pricing) |
| gpt-transcribe | Ukrainian not confirmed on the page | None found | No word times or speakers documented [[P]](https://developers.openai.com/api/docs/guides/speech-to-text) | Hosted | $0.27/h [[P]](https://developers.openai.com/api/docs/pricing) |
| Deepgram Nova-3 | Ukrainian alone; multilingual mode excludes it [[P]](https://developers.deepgram.com/docs/models-languages-overview) | None found | Not checked | Hosted | $0.26/h [[P]](https://deepgram.com/pricing) |
| Parakeet-TDT-0.6b-v3 | 25 European languages, including uk and ru | 6.8% on FLEURS (read speech) [[P]](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) | Word times | CC BY 4.0 | 0.69 GB quantised [[S]](https://ete.ua/en/rozpiznavannia-ukrainskoi-ta-rosiiskoi-movy-lokalno/) |
| Parakeet, Ukrainian fine-tune | uk + en; Russian not mentioned | 8.1% mean over 10 sets; Whisper large-v3 9.8% (author) | As base [U] | CC BY 4.0 | As base [U] |
| Whisper large-v3 | Weak at mixing | 6.3–6.5% on FLEURS [[S]](https://ete.ua/en/rozpiznavannia-ukrainskoi-ta-rosiiskoi-movy-lokalno/); 20.5% on Common Voice [[P]](https://github.com/egorsmkv/speech-recognition-uk) | Word times through WhisperX | MIT | large-v2 took 2.9–6.1 GB on an 8 GB card [[P]](https://github.com/SYSTRAN/faster-whisper) |

- **Weaker:** Canary-1b-v2 (CC BY 4.0) supports Ukrainian [[P]](https://huggingface.co/nvidia/canary-1b-v2) but scores 10.5% on FLEURS [S, as Parakeet].
- **No Ukrainian:** Qwen3-ASR [[P]](https://huggingface.co/Qwen/Qwen3-ASR-1.7B), Voxtral Transcribe 2 [[S]](https://mistral.ai/news/voxtral-transcribe-2), Cohere Transcribe [[S]](https://huggingface.co/blog/CohereLabs/cohere-transcribe-03-2026-release). AssemblyAI offers it only on its older Universal-2 [[P]](https://www.assemblyai.com/docs/speech-to-text/pre-recorded-audio/supported-languages).
- **Music.** Parakeet's WER rises from 6.3% on clean audio to 8.2% at 5 dB signal-to-noise and 19.9% at −5 dB [[P]](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3). I found no such figures for Ukrainian ads.
- **Separation licences.** Demucs says its weights' licence "is not clear" [[P]](https://github.com/adefossez/demucs). Kim's Mel-Band RoFormer is declared MIT by its author [[P]](https://huggingface.co/Ryan5453/unblend). ElevenLabs Voice Isolator costs $0.12/min.
- **Forced alignment.** WhisperX ships a default Ukrainian aligner [[P]](https://raw.githubusercontent.com/m-bain/whisperX/main/whisperx/alignment.py); ElevenLabs' aligner supports Ukrainian [[P]](https://elevenlabs.io/docs/overview/capabilities/forced-alignment); Qwen's does not.
- **Volume check [U].** 10,000 ads × 30 s ≈ 83 hours ≈ $8–23. Choose on accuracy, not price.

### 2.3 Avatars and lip-sync

I found no Ukrainian lip-sync benchmark. The nearest is a Russian-language human test in the Kandinsky S2V paper [[S]](https://arxiv.org/pdf/2610.19290). None of the open models documents Ukrainian, so test each one before you commit.

**Open weights**

| Model | Job | Licence | VRAM and speed | For offline ads? |
|---|---|---|---|---|
| InfiniteTalk | Photo or existing footage → lips, head and body, 480/720p | Apache-2.0 [[P]](https://github.com/MeiGen-AI/InfiniteTalk) | 12 GB minimum, 24 GB advised; ≈5 min per 6.2 s on a 4090 [[S]](https://aigcpanel.com/en/document/229) | **Yes, first to test.** Its audio encoder is a Chinese wav2vec2 model, so check Ukrainian lip shapes |
| LongCat-Video-Avatar 1.6 | Photo → talking video, 480/720p | MIT [[P]](https://github.com/meituan-longcat/LongCat-Video) | Not stated | **Yes, evaluate.** Uses Whisper-large for audio, which may suit Ukrainian better [U]; ranked above HeyGen in its authors' human test [[P]](https://huggingface.co/meituan-longcat/LongCat-Video-Avatar-1.6) |
| LatentSync 1.6 / 1.5 | Changes lips in footage, 512 px face | Apache-2.0 plus InsightFace problem | 18 GB / 8 GB [[P]](https://github.com/bytedance/LatentSync) | Only after replacing the face detector |
| MuseTalk 1.5 | Changes lips in footage, 256 px face | MIT, but its FAQ says to confirm commercial use of the weights with the HDTF dataset [[P]](https://github.com/TMElyralab/MuseTalk) | Runs on 4 GB; 30+ fps on a V100 | Drafts only; probably soft at 1080p [U] |
| LivePortrait | Copies expression from a **driving video**; no audio input [[P]](https://github.com/KlingAIResearch/LivePortrait) | MIT; replace InsightFace for commercial use [[P]](https://raw.githubusercontent.com/KlingAIResearch/LivePortrait/main/LICENSE) | Not checked | Niche: acting transfer |
| SoulX-FlashHead | Streaming talking head | Apache-2.0 [[P]](https://github.com/Soul-AILab/SoulX-FlashHead) | Lite: 96 fps on one 4090 | No: trained on 512 px face crops, weak on hands and body [[P]](https://arxiv.org/html/2602.07449) |
| LiveAvatar | Streaming avatar, 14B | Apache-2.0 [[P]](https://github.com/Alibaba-Quark/LiveAvatar) | Real time needs five GPUs of ≥80 GB | No |
| HunyuanVideo-Avatar | Photo → avatar | Excludes the EU, UK and South Korea, **including use of outputs there** [[P]](https://raw.githubusercontent.com/Tencent-Hunyuan/HunyuanVideo-Avatar/main/LICENSE) | 24–96 GB | Do not use |

**Hosted**

| Service | Job | Ukrainian | Price per minute |
|---|---|---|---|
| InfiniteTalk on WaveSpeed | As above, by API | Not stated | $1.80 (480p), $3.60 (720p) [[P]](https://wavespeed.ai/models/wavespeed-ai/infinitetalk) |
| Kling Avatar v2 on fal | Photo → avatar | Not stated | $3.37 [[P]](https://fal.ai/models/fal-ai/kling-video/ai-avatar/v2/standard) |
| HeyGen | Digital twin, photo avatar, translation | Yes, for translation with lip-sync [[P]](https://help.heygen.com/en/articles/11391941-video-translation-languages-we-support.md) | Photo $2.31, twin $7.20 [[S]](https://www.lifeinside.io/ai-avatar-tools/heygen-pricing) |
| ElevenLabs Lipsync | Changes lips in footage; cannot choose the speaker, weak on profiles and quick cuts [[P]](https://elevenlabs.io/docs/overview/capabilities/lipsync.md) | Not stated | $3.30 |
| Sync.so | Changes lips in footage | "Language-agnostic" [[P]](https://sync.so/docs/tutorials/video-dubbing-api-guide) | lipsync-2 $3.00, sync-3 $8.00 [[P]](https://sync.so/pricing) |
| Azure avatar | Stock presenter | With uk-UA voices [U] | $1.00 |
| LatentSync on fal | Changes lips in footage | Not stated | $0.20 per clip up to 40 s [[P]](https://fal.ai/models/fal-ai/latentsync) |

### 2.4 Dubbing

| Option | Ukrainian | Per minute | Limits |
|---|---|---|---|
| Azure video translation | Source and target [[P]](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support) | ≈$0.33 [U, from list prices] | Editable subtitles; no lip-sync mentioned [[P]](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/video-translation-overview) |
| HeyGen | Listed, direction not stated | $0.57 audio, $0.81–1.50 with lip-sync [S, as above] | Text-editing options not checked |
| ElevenLabs Dubbing v2.5 | Listed, direction not stated | $2.20, plus $3.30 lip-sync | Transcript editing by API is Enterprise-only; output is called a preview, so take the audio and remux [[P]](https://elevenlabs.io/docs/overview/capabilities/dubbing) |
| Own pipeline | You choose the models | ≈$0.30 audio, mostly three v4 takes [U] | You maintain it |

Recommended own pipeline [U]: transcribe with word times → translate each segment with a character budget, asking for two or three lengths → synthesise → measure → pick the closest → stretch time by at most 5–8%, otherwise retranslate → align → mix over the original music → lip-sync only shots with a visible speaking face. ElevenLabs v4 has no speed slider, so length must be solved in the text.

### 2.5 Cost of a 30-second ad

Assumptions [U]: 500 characters, three voice takes, prices from the tables above (the HeyGen rate is secondary), RTX 4090 at $0.89/hour [[P]](https://www.runpod.io/pricing).

| | Cheap hosted | Premium hosted | Self-hosted |
|---|---|---|---|
| Voice | Azure: 1,500 × $15/1M = **$0.02** | ElevenLabs v4: 1,500 × $80/1M = **$0.12** | ZONOS3-Mini on your card: **≈$0** |
| Avatar, one render | Azure presenter: 0.5 × $1.00 = **$0.50**; or InfiniteTalk 480p: 30 × $0.03 = **$0.90** | HeyGen twin: 0.5 × $7.20 = **$3.60**; or Sync sync-3: 0.5 × $8 = **$4.00** | InfiniteTalk, 4 steps: 30 ÷ 6.2 × 5 min ≈ 24 min = **$0.36** |
| Total | $0.52–0.92 | $3.72–4.12 | ≈$0.36 |
| If half the renders are rejected | $1.02–1.82 | $7.32–8.12 | ≈$0.72, plus idle time and your labour |

Self-hosting InfiniteTalk saves about $0.54 per render, or $540 per 1,000 renders, before idle time and maintenance. It is not worth doing at MVP volume.

### 2.6 Music, effects and loudness

- **Eleven Music**, $0.15/min: commercial use is allowed except film, TV, radio and studio games; ads are not named. Self-serve plans are for individuals or small teams and ban building a music library [[P]](https://elevenlabs.io/eleven-music-model-specific-terms). A SaaS should get written confirmation.
- **Lyria 4**, $0.10 per song up to 5 minutes [[P]](https://aistudio.google.com/docs/pricing); commercial terms not checked.
- **ACE-Step 1.5**: MIT and under 4 GB of VRAM, but the repository does not describe its training data [[P]](https://github.com/ace-step/ACE-Step-1.5). Keep it out of client ads.
- **Stable Audio 3**: open small and medium models; the vendor says it trained on licensed data and requires an Enterprise licence above $1M revenue [[S]](https://stability.ai/explainers/stable-audio-vs-competitors-licensing-export-rights-and-self-hosting-compared).
- **Sound effects**: ElevenLabs, $0.12/min. Pin the model: SFX v2 is still the default but is removed on 1 March 2027 [[P]](https://elevenlabs.io/docs/overview/models).
- **Loudness**: I found no official TikTok or Meta target. Use −14 LUFS and −1 dBTP as a working value [[S]](https://www.forasoft.com/learn/audio-for-video/articles-audio/lufs-targets-per-platform-2026).

### 2.7 Consent and disclosure rules to enforce

| Rule | Product behaviour |
|---|---|
| ElevenLabs professional clones: only the voice's owner may create one, then share it [[P]](https://elevenlabs.io/docs/help-center/product/voices/voice-cloning/can-i-create-a-professional-voice-clone-of-someone-elses-voice.md). Any cloning needs "explicit and informed consent" [[P]](https://elevenlabs.io/use-policy) | Invite the voice talent to create and share the clone; never upload it for them |
| Ukraine: written consent for a person's image or name in ads; fines of five times the ad cost. Bill 12253 would add voice and awaits its second reading [[S]](https://yur-gazeta.com/publications/practice/zahist-intelektualnoyi-vlasnosti-avtorske-pravo/dipfeyki-ta-vikoristannya-chuzhogo-oblichchya-v-reklami-pravovi-riziki-shikontentu.html) | Treat voice as covered now |
| EU AI Act Article 50, since 2 August 2026 [[P]](https://digital-strategy.ec.europa.eu/en/policies/code-practice-ai-generated-content) | Keep provider watermarks, add your own marking because the SaaS may count as a provider [U], and disclose deepfakes |
| New York: conspicuous disclosure of synthetic performers; audio-only ads and pure translation are exempt; $1,000, then $5,000 [[P]](https://www.nysenate.gov/legislation/bills/2025/S8420/amendment/A) | Disclosure flag per asset and market |
| TikTok: mandatory label for AI-generated or significantly modified image, video **or audio** (page dated September 2025) [[P]](https://ads.tiktok.com/help/article/about-ad-disclaimers-in-tiktok-ads-manager?lang=en) | Set the label at publishing |
| Meta: "AI info" label, shown beside "Sponsored" when its own tools add a photorealistic person [[S]](https://about.fb.com/news/2025/02/gen-ai-transparency-metas-ads-products/) | Preserve provenance metadata |

Store one consent record per voice or face: person, scope, markets, languages, expiry, revocation, evidence file. Block generation without a valid record, block public figures, and delete vendor clones on revocation.

## 3. Recommendations by tier

**What your 8 GB card can do [U]:** faster-whisper (measured on 8 GB), Parakeet, ZONOS3-Mini, mova-tts, MuseTalk and LatentSync 1.5 should fit; dots.tts is borderline. InfiniteTalk needs a rented GPU.

### MVP

- **Voice:** ElevenLabs v4. It covers every target language and followed stress marks in the small test. Audition voices by ear, because that tester rejected the library's most popular Ukrainian ones. Alternatives: Azure for the lowest cost with two fixed voices; Respeecher for Ukrainian once ad rights are confirmed.
- **Stress step:** `ukrainian-word-stress`, then `naholos` for ambiguous words, numbers written out as words, and an editor where a click moves the stress. Save each correction to the tenant's dictionary.
- **Transcription:** run Scribe v3 and MAI-Transcribe-2.5 on about 50 of your own ads and keep the winner. Use Parakeet or faster-whisper on the 8 GB card as the local fallback.
- **Avatars:** send the same ten 30-second Ukrainian clips through hosted InfiniteTalk, Kling Avatar v2 and HeyGen photo avatars (about $45 [U]) and choose by eye. If quality is close, take InfiniteTalk, because the same model can later be self-hosted. Add HeyGen twins when a client needs a real person, and Sync or ElevenLabs Lipsync for real footage.
- **Dubbing:** the audio-first pipeline above, with captions and no lip-sync by default.

### Advanced

- **Ukrainian evaluation set:** about 200 sentences with marked stress, homographs, brand names and numbers. Score stress by human listening, plus WER, duration error and speaker similarity.
- **ZONOS3-Mini** for drafts and bulk variants. Start with English, German, Polish and Spanish; add Ukrainian after a listening test. dots.tts is the alternative.
- **Self-hosted transcription:** the Ukrainian Parakeet fine-tune for uk/en ads, the base model for Russian, WhisperX for alignment.
- **Self-hosted avatars:** compare InfiniteTalk and LongCat 1.6 on rented 24 GB+ GPUs once volume passes roughly 1,000 renders a month [U]. Judge by human pairwise votes; the automatic Sync-C lip-sync score often disagrees with people [[S]](https://arxiv.org/pdf/2610.19290).

### Research Lab

- Fine-tune ZONOS3-Mini or dots.tts on consented Ukrainian voices with stress-marked text, with mova-tts as the baseline.
- Fine-tune Parakeet on mixed Ukrainian–Russian ad speech.
- FlashHead with LiveKit as an interactive product presenter, a separate product from ad rendering.

## 4. Traps and myths

- **"Soniox has 1.25% WER in Ukrainian."** Its Ukrainian comparison page gives that figure for an English benchmark [[P]](https://soniox.com/compare-stt/soniox-vs-elevenlabs/ukrainian).
- **"Setting the language to `uk` removes Russian influence."** In the small ElevenLabs test, «руки» got Russian vowels in every voice despite the setting.
- **"Prices per character are comparable."** Fish bills bytes, so Cyrillic costs about double.
- **"Every transcription API returns word times."** OpenAI documents them only for `whisper-1`, which closes on 26 February 2027.
- **"A library voice is permanent."** An owner can withdraw it, and without a notice period access ends at once [[S]](https://elevenlabs.io/docs/help-center/product/voices/voice-library/what-is-a-notice-period). Archive rendered audio and prefer voices you have contracts for.
- **"Stock avatars are exclusive."** Other companies can use the same HeyGen face [[S]](https://www.heygen.com/en-gb/blog/how-to-choose-heygen-stock-avatar).

## 5. Could not verify

- Any independent comparison of Ukrainian stress or naturalness across vendors.
- Ukrainian WER for Scribe v3, MAI-Transcribe-2.5, gemini-transcribe-1, gpt-transcribe or Soniox, and any score under ad-style music.
- Ukrainian lip-sync quality for any model listed.
- Official HeyGen rates (published as an image), including the new Avatar 6, and whether ElevenLabs' timestamp endpoint supports v4.
- Whether Gemini 3.8 TTS omits Ukrainian on purpose, since the 2.5 generation lists it.
- Respeecher's ad rights for API output; Azure and Google output terms.
- Ukrainian support and prices for D-ID, Synthesia and Hedra.
- VRAM for LongCat 1.6 and FlashHead; dots.tts and ZONOS3-Mini on an 8 GB card.
- Commercial terms for Lyria and Suno.
- Article 32 of Ukraine's state-language law, on the language of advertising (the official page returned no text).

## 6. Sources

Every other link sits beside its claim. These carry the recommendations:

- **Ukrainian stress:** [UNLP 2025 paper](https://aclanthology.org/2025.unlp-1.11.pdf), [ElevenLabs/Gemini listening test](https://github.com/krambertech/lymi/pull/864), [Respeecher input guide](https://space.respeecher.com/docs/space/tts-input-tips.md)
- **Speech synthesis:** [ZONOS3-Mini report](https://arxiv.org/pdf/2611.16525), [dots.tts paper](https://arxiv.org/html/2606.07080v1), [ElevenLabs API prices](https://elevenlabs.io/pricing/api), [OpenAI deprecations](https://developers.openai.com/api/docs/deprecations)
- **Recognition:** [Parakeet v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3), [Ukrainian fine-tune](https://huggingface.co/ihnatov-yuri/parakeet-tdt-0.6b-v3-uk), [MAI-Transcribe docs](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/mai-transcribe), [denoising study](https://arxiv.org/abs/2512.17562)
- **Avatars:** [InfiniteTalk](https://github.com/MeiGen-AI/InfiniteTalk), [LongCat 1.6](https://huggingface.co/meituan-longcat/LongCat-Video-Avatar-1.6), [LatentSync detector](https://raw.githubusercontent.com/bytedance/LatentSync/main/latentsync/utils/face_detector.py), [InsightFace](https://github.com/deepinsight/insightface)
- **Law and policy:** [New York S8420-A](https://www.nysenate.gov/legislation/bills/2025/S8420/amendment/A), [EU code of practice](https://digital-strategy.ec.europa.eu/en/policies/code-practice-ai-generated-content), [TikTok disclaimers](https://ads.tiktok.com/help/article/about-ad-disclaimers-in-tiktok-ads-manager?lang=en), [Synthesia policy](https://www.synthesia.io/legal/acceptable-use-policy)
