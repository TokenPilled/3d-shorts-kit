# Third-party sources and licences

Checked against the upstream sources on 30 November 2026. The kit's `LICENSE` covers its own code, documentation,
procedural objects, inline pixel glyphs and project-rendered reference pictures. It does not replace the licences below.

## Included in the source kit

| Files | Origin and licence | Redistribution notes |
|---|---|---|
| `workshop/assets/world_atlas/land-110m.json` | [world-atlas](https://github.com/topojson/world-atlas), ISC, copyright 2013–2019 Michael Bostock; underlying [Natural Earth data](https://www.naturalearthdata.com/about/terms-of-use/) are public domain | The complete ISC notice is retained beside the data in `workshop/assets/world_atlas/LICENSE`. Keep it when copying these files. [Upstream notice](https://github.com/topojson/world-atlas/blob/master/LICENSE). |

There are no bundled audio recordings, neural-model weights, downloaded 3D models, browser binaries or font files.
The pixel glyphs in `workshop/engine/font.js` and extra UI glyphs are inline project artwork, rather than a copied font package.
Some optional scene helpers and contact sheets request fonts already installed on the user's system; those fonts are not redistributed.
Reference PNGs are selected renders from the project's own scenes, without third-party screenshots, logos or private information.

## Downloaded sound effects and music

`workshop/get_sounds.py` downloads these into `sounds/`, which is excluded from the source distribution. It retains the Kenney
pack licence texts and writes `sounds/SOURCES.md`. CC0 permits reuse and redistribution, including commercial projects;
credit is appreciated but not required. The [CC0 1.0 terms](https://creativecommons.org/publicdomain/zero/1.0/) remain the source of the permission.

| Source | Licence | Source page |
|---|---|---|
| Kenney Interface Sounds | CC0-1.0 | [Interface Sounds](https://kenney.nl/assets/interface-sounds) |
| Kenney Impact Sounds | CC0-1.0 | [Impact Sounds](https://kenney.nl/assets/impact-sounds) |
| Kenney RPG Audio | CC0-1.0 | [RPG Audio](https://kenney.nl/assets/rpg-audio) |
| Kenney Casino Audio | CC0-1.0 | [Casino Audio](https://kenney.nl/assets/casino-audio) |
| HoliznaCC0, “Day Jobs” | CC0-1.0, as declared for the source album | [Only In The Milky Way Part 2](https://freemusicarchive.org/music/holiznacc0/only-in-the-milky-way-part-2/) |
| HoliznaCC0, “Video Games” | CC0-1.0 | [Track licence](https://freemusicarchive.org/music/holiznacc0/only-in-the-milky-way-part-2/video-games/) |
| HoliznaCC0, “Big Ass Robots” | CC0-1.0 | [Track licence](https://freemusicarchive.org/index.php/music/holiznacc0/only-in-the-milky-way-part-2/big-ass-robots/) |

The music downloader checks the album's CC0 declaration; it does not independently prove every recording's provenance.
At this review the “Day Jobs” individual FMA track page was unavailable, so its entry relies on the album declaration and
the artist's [CC0 dedication](https://holiznacc0.bandcamp.com/track/day-jobs). The other two track pages also declare CC0.
Do not silently substitute a recording from an unrelated source if a download fails.

## Software and models installed separately

`setup/setup.py` obtains Node and Python packages through npm and pip. Kokoro and faster-whisper fetch model files on first use.
These are dependencies, not files included in the source kit. Keep each installed package's original licence, notices and third-party
licences; the table identifies the main components and does not certify every transitive dependency or wheel's embedded libraries.

| Component | Upstream licence | Source or licence declaration |
|---|---|---|
| three.js 0.170.0, including imported addons | MIT | [r170 licence](https://github.com/mrdoob/three.js/blob/r170/LICENSE) |
| Puppeteer 24.43.1 | Apache-2.0 | [Versioned licence](https://github.com/puppeteer/puppeteer/blob/puppeteer-v24.43.1/LICENSE) |
| Chrome for Testing downloaded by Puppeteer | Google Chrome terms plus component-specific open-source licences | [Chrome terms](https://www.google.com/chrome/terms/); open-source notices are available through `chrome://credits`. A browser is not covered by Puppeteer's Apache licence. |
| Kokoro Python library | Apache-2.0 | [Library licence](https://github.com/hexgrad/kokoro/blob/main/LICENSE) |
| Kokoro-82M model and default `af_heart` voice | Apache-2.0 as declared by the model repository | [Model card](https://huggingface.co/hexgrad/Kokoro-82M), [voice inventory](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md). If choosing another voice, check its listed credits and conditions separately. |
| Misaki grapheme-to-phoneme library | Apache-2.0 | [Licence](https://github.com/hexgrad/misaki/blob/main/LICENSE) |
| spaCy and English `en_core_web_sm` model | MIT | [spaCy licence](https://github.com/explosion/spaCy/blob/master/LICENSE), [English model declaration](https://huggingface.co/spacy/en_core_web_sm) |
| eSpeak NG, if used as pronunciation fallback | GPL-3.0-or-later, with additional component notices | [Upstream licence information](https://github.com/espeak-ng/espeak-ng#license-information), [COPYING](https://github.com/espeak-ng/espeak-ng/blob/master/COPYING). Installed separately or by a dependency; not relicensed as MIT or Apache. |
| faster-whisper | MIT | [Licence](https://github.com/SYSTRAN/faster-whisper/blob/master/LICENSE) |
| Whisper `small.en` model, converted for CTranslate2 | MIT | [Converted model card](https://huggingface.co/Systran/faster-whisper-small.en), [original Whisper licence](https://github.com/openai/whisper/blob/main/LICENSE) |
| CTranslate2 | MIT | [Licence](https://github.com/OpenNMT/CTranslate2/blob/master/LICENSE) |
| PyAV | BSD-3-Clause; bundled FFmpeg libraries have their own terms | [Licence](https://github.com/PyAV-Org/PyAV/blob/main/LICENSE.txt) |
| NumPy | BSD-3-Clause; binary distributions include further notices | [Licence](https://github.com/numpy/numpy/blob/main/LICENSE.txt) |
| SciPy | BSD-3-Clause; binary distributions include further notices | [Licence](https://github.com/scipy/scipy/blob/main/LICENSE.txt) |
| Pillow | MIT-CMU / historical PIL licence, plus component licences in wheels | [Licence](https://github.com/python-pillow/Pillow/blob/main/LICENSE) |
| SoundFile | BSD-3-Clause | [Licence](https://github.com/bastibe/python-soundfile/blob/master/LICENSE) |
| libsndfile used by SoundFile | LGPL-2.1-or-later; bundled codecs carry their own notices | [Source and licensing](https://github.com/libsndfile/libsndfile), [COPYING](https://github.com/libsndfile/libsndfile/blob/master/COPYING) |
| PyTorch | BSD-style licence, plus included third-party notices | [Licence](https://github.com/pytorch/pytorch/blob/main/LICENSE) |
| FFmpeg/ffprobe, supplied by the user | LGPL-2.1-or-later by default; enabling GPL components makes the build GPL, and nonfree components can restrict redistribution | [FFmpeg legal information](https://ffmpeg.org/legal.html). Check the actual binary with `ffmpeg -L` and `ffmpeg -buildconf`; the kit invokes it as a separate program. |

Node.js and Python themselves are prerequisites rather than redistributed runtimes. See the [Node.js licence](https://github.com/nodejs/node/blob/main/LICENSE)
and [Python licence](https://docs.python.org/3/license.html) for their runtime and component notices.
Other packages resolved by npm/pip, and native codecs or numerical libraries inside wheels, retain their own licences.
Before redistributing an installed environment, browser, model cache or binary bundle, inventory that exact environment and preserve
its required notices, licences and any corresponding-source obligations. The source kit does not include that environment.

## Optional downloaded 3D assets

`workshop/asset_search.py` supports [Kenney asset packs](https://kenney.nl/assets) and [Poly Haven](https://polyhaven.com/license).
Their supported downloadable assets are CC0-1.0. Kenney pack licences are checked and retained; Poly Haven identifies its assets as CC0.
No such model is included in the source kit's empty `workshop/assets/catalog.json`. Record the exact asset URL, author, licence and
retained licence file when adding one to a video or redistributing it. Asset rights and website/API terms are separate.
