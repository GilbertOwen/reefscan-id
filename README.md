<p align="center">
  <img src="docs/img/hero.svg" alt="ReefScan-ID: coral reef health from diver photos, estimated in the browser" width="100%">
</p>

<p align="center">
  Live app: <a href="https://gilbertowen.github.io/reefscan-id/"><b>gilbertowen.github.io/reefscan-id</b></a>
  &nbsp;·&nbsp; <a href="https://huggingface.co/ReefScanID/reefscan-id-models"><b>Models on Hugging Face</b></a>
  &nbsp;·&nbsp; SegFormer-B0 &nbsp;·&nbsp; EfficientNet-B0 &nbsp;·&nbsp; onnxruntime-web
</p>

# ReefScan-ID

**Coral reef health estimation from underwater photos with deep learning.**

A diver uploads the photos of one dive. ReefScan-ID finds the coral in each photo, checks points on the seabed as healthy, bleached or dead coral or substrate, and reports the live coral cover of the session with its KepMenLH category. Both models run in the browser, so photos are never sent to a server. The result is a rough estimate for screening sites, not an official survey.

**Course:** COMP6826001 Deep Learning, BINUS University, odd semester 2026/2027<br>
**Team:** Gilbert Owen, Bambang Aranaya Saputra, Yovan Winardo ([Team](#team))

---

## Contents

1. [What is ReefScan-ID?](#what-is-reefscan-id)
2. [Try the app](#try-the-app)
3. [Problem and approach](#problem-and-approach)
4. [How it works](#how-it-works)
5. [Features](#features)
6. [Results](#results)
7. [Limitations](#limitations)
8. [Architecture](#architecture)
9. [Repository layout](#repository-layout)
10. [Run locally](#run-locally)
11. [Data and licences](#data-and-licences)
12. [Team](#team)
13. [Links](#links)

---

## What is ReefScan-ID?

A point-count reef survey estimates how much of the seabed is covered by live coral by checking what lies under a set of points on photos of the seabed. ReefScan-ID does the same on a diver's photos: it puts points on every photo, decides what lies under each point, and turns the counts into three numbers for the dive.

- **Live coral cover** (T_live): healthy and bleached coral points, out of all seabed points.
- **Bleached share** (P_bleached): bleached points, out of the live coral points. Shown separately, as a warning.
- **Category:** the live cover on the bands of Keputusan Menteri Negara LH No. 4 Tahun 2001: Buruk (below 25%), Sedang (25 to 49.9%), Baik (50 to 74.9%), Baik sekali (75% and above).

The unit is one dive session: all photos of one dive at one site are analysed together, and the session value is the mean of its photos.

---

## Try the app

The app is live at https://gilbertowen.github.io/reefscan-id/ (GitHub Pages, deployed from `main` by `.github/workflows/pages.yml`). It also runs locally with two commands (see [Run locally](#run-locally)); **Coba dengan foto contoh** on the upload screen analyses 10 Coralscapes validation photos, 4 of them with bleaching. The interface is in Indonesian.

<table>
  <tr>
    <td width="50%"><img src="docs/img/app-home.jpg" alt="Beranda"><br><sub><b>Beranda.</b> What the app does, in plain words, for surveyors, NGOs, researchers and divers.</sub></td>
    <td width="50%"><img src="docs/img/app-sesi.jpg" alt="Sesi baru"><br><sub><b>Sesi baru.</b> Upload the photos of one dive; date and GPS come from EXIF when the camera saved them.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/img/app-ringkasan.jpg" alt="Ringkasan sesi"><br><sub><b>Ringkasan.</b> Live cover with its category, bleaching, what the seabed holds, and how far to trust the result.</sub></td>
    <td width="50%"><img src="docs/img/app-foto.jpg" alt="Detail foto"><br><sub><b>Detail foto.</b> Every point with its label, uncertain points circled, and what the model looked at for the selected point.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/img/app-peta.jpg" alt="Peta"><br><sub><b>Peta.</b> Sites on a map of Indonesia drawn in the page. The dashed pins are made-up demo data and say so.</sub></td>
    <td width="50%"><img src="docs/img/app-laporan.jpg" alt="Laporan PDF"><br><sub><b>Laporan PDF.</b> One A4 page to share, saved from the browser's print dialog.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/img/phone-ringkasan.jpg" alt="Ringkasan on a phone" width="240">
  &nbsp;&nbsp;
  <img src="docs/img/phone-foto.jpg" alt="Detail foto on a phone" width="240">
  &nbsp;&nbsp;
  <img src="docs/img/phone-peta.jpg" alt="Peta on a phone" width="240">
</p>

<sub>Screenshots: the 10 demo photos (Coralscapes validation, Red Sea) analysed with 60 points per photo in Chrome on 2026-12-03.</sub>

---

## Problem and approach

| Problem | What ReefScan-ID does |
|---|---|
| Reading reef condition from many dive photos by hand takes time and training. | The user uploads the whole dive. The app labels points on every photo and averages the photos, like a point-count survey. |
| One number hides where the model is unsure. | Points with a low label probability are marked as uncertain (*titik ragu*), and every point can be opened, checked and corrected. |
| Reef photos can be sensitive, and uploading many large photos is slow on a weak connection. | Both models run in the browser. Photos are read on the device and never uploaded; the models are cached after the first visit. |
| A change between two dives may only be model error. | Upload the CSV of the previous session at the same site: the app calls a change real only when it is larger than the model's mean error per photo (±5.6 points at 60 points). |
| A model estimate is not an official survey. | The category is labelled as a rough estimate, with its limits, and the app points to UPT or LIT surveys for official reports. |

---

## How it works

<p align="center">
  <img src="docs/img/flow.svg" alt="Six steps: upload a dive session, stage 1 finds the coral, 60 points are placed, stage 2 checks the coral points, numbers per photo, session result on the KepMenLH bands" width="100%">
</p>

1. **Upload** the photos of one dive. Each photo is scaled to 1024 px high, keeping its aspect ratio.
2. **Stage 1, SegFormer-B0** (pretrained `nvidia/mit-b0`, 3.7 M parameters) labels every pixel as coral, substrate or other, on the photo scaled to 512 px high. Trained on the 1,517 Coralscapes train photos.
3. **Points:** one random point in each cell of a grid, inside a 128 px border, with a fixed seed per photo. The app uses 60 points (6 × 10) by default and offers 30 (5 × 6), the two densities of E4.
4. **Stage 2, EfficientNet-B0** (ImageNet weights, fine-tuned) labels a 128 px patch around each coral point as healthy, bleached or dead. Trained on Coralscapes patches and NOAA patches (the "both" run of E3). Substrate points count as seabed; other points (fish, water, gear) are not counted.
5. **Per photo:** live cover and bleached share from the point counts. A point whose label probability is below 0.65 is flagged as uncertain. The threshold was set on validation (notebook 13): 20% of validation points are flagged, and 51% of the flagged points are wrong against 17% of the rest. Flagged points stay in the count, because leaving them out raised the validation MAE of live cover from 10.33 to 10.81.
6. **Per session:** the mean over the photos, placed on the KepMenLH bands.

The browser reproduces the notebooks exactly: Pillow's bilinear resize and numpy's PCG64 point generator are ported to JavaScript, and `npm test` in `app/` checks the browser engine against the Python reference, with the same label at every point.

---

## Features

| Screen | What it does |
|---|---|
| **Sesi baru** | Up to 50 photos (JPG, PNG or WebP) per session; dive date and GPS from EXIF; location typed or picked on the map; 30 or 60 points per photo |
| **Proses** | Photos analysed one by one in a web worker, so the page stays smooth: 10 photos in 7.1 s (0.6 to 0.9 s per photo) in Chrome on a 6-core laptop, measured 2026-11-21 |
| **Ringkasan** | Live cover and category, bleaching, seabed composition, every photo grouped by its own category, a plain-language summary, how far to trust the result, and next steps |
| **Detail foto** | Points over the photo, the stage 1 coral area, the 128 px patch and its class activation map (CAM), class probabilities, manual correction of a label, and leaving a photo out of the session |
| **Laporan PDF and CSV** | One A4 report through the print dialog; CSV per photo and per point, with Indonesian column names |
| **Compare** | Upload the "CSV per foto" of an earlier session at the same site to see the change against the model's error |
| **Peta** | Indonesia drawn in the page from Natural Earth (no map tiles, no third-party requests); the current session as a pin; 10 made-up demo sites, labelled as such and easy to hide |
| **Tentang** | Method, limits, licences and privacy |

---

## Results

Every number below comes from a run of the team's notebooks; settings, photo counts and commits are in [docs/handoff.md](docs/handoff.md#results-so-far). Models were picked on validation data only. The test set was used once, for E4. The reading of the results is in the Observation cells of each notebook.

**E1, stage 1 segmentation.** Coralscapes validation, 166 photos at 512 × 1024 (notebooks 02 and 07).

| Model | Parameters | mIoU | Coral IoU | Substrate IoU | Other IoU |
|---|---|---|---|---|---|
| U-Net from scratch | 1,927,075 | 0.5944 | 0.4773 | 0.5957 | 0.7102 |
| SegFormer-B0, pretrained (used in the app) | 3,714,915 | 0.6775 | 0.6284 | 0.6733 | 0.7309 |

**E2, stage 2 patch classification.** 2,320 Coralscapes validation patches (notebooks 05 and 06).

| Model | Macro-F1 | Recall healthy | Recall bleached | Recall dead |
|---|---|---|---|---|
| ResNet50 frozen + logistic regression | 0.6641 | 0.743 | 0.651 | 0.779 |
| EfficientNet-B0 fine-tuned, Coralscapes patches | 0.7713 | 0.884 | 0.585 | 0.773 |

**E3, stage 2 training data** (notebook 05). NOAA validation is exploratory only, because almost all of its sites also appear in NOAA train.

| Training data | Coralscapes val macro-F1 | NOAA val macro-F1 (exploratory) |
|---|---|---|
| Coralscapes patches | 0.7713 | 0.572 |
| NOAA | 0.2738 | 0.866 |
| Both (used in the app, epoch 9) | 0.7743 | 0.856 |

**E4, end to end.** The cascade against a direct 5-class SegFormer-B0, on the 392 Coralscapes test photos, run once (notebook 10). Ground truth comes from the true masks at the same points. MAE is in percentage points per photo; 30 points is the primary result and 60 points the predefined secondary analysis.

| Method | Points | MAE live cover | MAE bleached share | Category agreement |
|---|---|---|---|---|
| Cascade | 30 | 6.43 | 5.08 | 79.3% |
| Direct 5-class | 30 | 7.11 | 3.60 | 74.4% |
| Cascade | 60 | 5.60 | 4.38 | 82.6% |
| Direct 5-class | 60 | 6.59 | 4.13 | 78.8% |

Bootstrap 95% intervals on the same test photos (notebook 13):

| Quantity | Value | 95% interval |
|---|---|---|
| MAE of live cover, cascade minus direct, 30 points | −0.72 | −1.55 to 0.09 |
| MAE of live cover, cascade minus direct, 60 points | −0.78 | −1.39 to −0.16 |
| MAE of live cover, cascade, 60 minus 30 points | −0.94 | −1.70 to −0.18 |
| Category agreement, cascade, 30 points | 79.3% | 75.1% to 83.3% |
| Mean bias of bleached share, cascade | −2.95 | −4.93 to −1.11 |

**Simulated photo conditions.** MAE of live cover on the validation photos at 30 points, with each condition applied to every photo (notebook 13).

| Condition | MAE live cover |
|---|---|
| Clean photos | 10.33 |
| Turbidity 50% | 14.84 |
| Mild blue cast | 13.57 |
| Strong blue cast | 29.54 |
| Blur 5 px | 16.97 |
| Dark with strong noise | 19.48 |
| JPEG quality 10 | 11.49 |
| Quarter resolution | 13.83 |

Notebooks 11 to 13 (aspect ratio check, ONNX parity, analysis) are on the team Drive and not in this repository yet; the numbers the app uses from them are in [app/data/analysis.json](app/data/analysis.json).

---

## Limitations

- **Not tested in Indonesia.** Training and test photos come from the Red Sea (Coralscapes) and Hawaii (NOAA). No Indonesian reef photo has been labelled or tested.
- **Diver photos are not transect photos.** The KepMenLH bands were made for transect surveys with photos taken straight down; diver photos are oblique, so the category is a rough screen.
- **Bleaching is under-read.** On the test photos the cascade reads 57.1% of the truly bleached points as bleached (direct model: 83.4%), and its bleached share has a mean bias of −2.95 points.
- **Dead coral looks like rock.** 49.1% of truly dead coral points are read as substrate (direct model: 43.7%).
- **Photo quality matters.** Turbidity, blue cast, blur and darkness raise the error (see the simulated conditions above).
- **The photo edge is not sampled.** Results describe the photo interior; no point falls in the outer 128 px.
- **Licence of stage 1.** The stage 1 model derives from `nvidia/mit-b0` and falls under the NVIDIA Source Code License for SegFormer: non-commercial use (research or evaluation) only.
- **The Peta demo sites are made up.** Sites, dates and numbers in `app/data/map-demo.json` only show the layout.

---

## Architecture

<p align="center">
  <img src="docs/img/architecture.svg" alt="Training in Google Colab and Drive, models on Hugging Face, the app on a static host, and both models running in a web worker in the user's browser" width="100%">
</p>

| Part | Technology | Where |
|---|---|---|
| Training and evaluation | PyTorch, Hugging Face `transformers` (SegFormer), `torchvision` (EfficientNet-B0), in Colab notebooks | Google Colab, shared Google Drive for data and checkpoints |
| Export | `tools/export_onnx.py`: both models to ONNX, 31 MB in all | Local |
| Model hosting | [ReefScanID/reefscan-id-models](https://huggingface.co/ReefScanID/reefscan-id-models): the two ONNX files and the 10 demo JPEGs | Hugging Face, one pinned commit |
| App | Plain JavaScript (no framework), onnxruntime-web (WASM, up to 4 threads), a web worker, the Cache API | GitHub Pages, deployed from `main` by a GitHub Actions workflow |

- **Photos never leave the device.** The worker reads each photo from the file the page passes in.
- **The app loads the models from one pinned Hugging Face commit**, never `main`, and checks each download against the sha256 in `app/models/models.json` before caching it.
- **`coi-sw.js` turns on cross-origin isolation** (COOP/COEP) through a service worker, so onnxruntime-web can use several threads on a static host that cannot set headers.

More detail on the app, its protocol and its checks: [app/README.md](app/README.md).

---

## Repository layout

```
reefscan-id/
├── notebooks/        Colab notebooks 01 to 10: EDA, stage 1 and stage 2 training, baselines, test data, E4
├── app/              The web app: both models in the browser
│   ├── js/             engine.js (the cascade), worker.js, main.js (screens), map.js, charts and icons
│   ├── data/           numbers from the notebooks, the Indonesia map, the made-up demo sites
│   ├── models/         models.json: the pinned Hugging Face commit and the sha256 of both models
│   ├── test/           parity test: the browser engine against the Python reference
│   └── README.md       how the app works, how to run and test it
├── tools/            export_onnx.py, serve_app.py (local server), make_map.py (the Indonesia map)
├── src/              shared Python code (empty for now)
└── docs/             handoff.md (decisions and results), data-licenses.md, img/ (images of this README)
```

Raw data, processed data and model checkpoints are not stored in this repository. They live in the shared Google Drive folder or on Hugging Face.

---

## Run locally

**The app** needs Node.js with npm and Python 3.

```bash
git clone https://github.com/GilbertOwen/reefscan-id.git
cd reefscan-id/app
npm install                          # also copies onnxruntime-web into app/vendor/
cd ..
python -I tools/serve_app.py 5173    # from the repository root
```

Open http://localhost:5173. The first visit to **Sesi baru** downloads the two models (31 MB) from Hugging Face; later visits use the browser cache. The parity test and how to try a new model export before uploading it are in [app/README.md](app/README.md).

**The notebooks** run in Google Colab:

1. In Google Drive, open the shared `ReefScan-ID` folder and choose **Add shortcut to Drive** into My Drive (ask Gilbert for access).
2. In Colab: **File → Open notebook → GitHub**, pick `GilbertOwen/reefscan-id`, open a notebook and pick a T4 GPU runtime.
3. Work on your own branch and open a pull request for another member to review. See [docs/handoff.md](docs/handoff.md#how-to-start).

---

## Data and licences

| Item | Source | Licence |
|---|---|---|
| Coralscapes (EPFL): training, stage 2 patches, the only end-to-end test set, demo photos | [huggingface.co/datasets/EPFL-ECEO/coralscapes](https://huggingface.co/datasets/EPFL-ECEO/coralscapes) | Apache-2.0 |
| NOAA PIFSC ESD Coral Bleaching Classification Dataset v1: extra healthy and bleached patches for stage 2 | [huggingface.co/datasets/NMFS-OSI/NOAA-PIFSC-ESD-CORAL-Bleaching-Dataset](https://huggingface.co/datasets/NMFS-OSI/NOAA-PIFSC-ESD-CORAL-Bleaching-Dataset) | Public Domain (NOAA Open Data) |
| SegFormer `nvidia/mit-b0`: the base of stage 1 | [huggingface.co/nvidia/mit-b0](https://huggingface.co/nvidia/mit-b0) | NVIDIA Source Code License for SegFormer (non-commercial) |
| Natural Earth 1:50m: the Indonesia map | [naturalearthdata.com](https://www.naturalearthdata.com) | Public domain |
| Hero video "Scuba Diver Exploring Vibrant Coral Reef Underwater" by Jun Ho Lee | Pexels | Pexels License |
| Inter, Plus Jakarta Sans: the app's fonts | `app/fonts/` | SIL Open Font License 1.1 |

Citations and how each dataset is used: [docs/data-licenses.md](docs/data-licenses.md).

> J. Sauder, V. Domazetoski, G. Banc-Prandi, G. Perna, A. Meibom and D. Tuia, "The Coralscapes Dataset: Semantic Scene Understanding in Coral Reefs," arXiv:2503.20000, 2025.
>
> Pacific Islands Fisheries Science Center (2025). Ecosystem Sciences Division (ESD). NOAA ESD Coral Bleaching Classification Dataset v1.

ReefScan-ID is not affiliated with NOAA.

---

## Team

COMP6826001 Deep Learning, BINUS University.

| Name | GitHub |
|---|---|
| Gilbert Owen | [@GilbertOwen](https://github.com/GilbertOwen) |
| Bambang Aranaya Saputra | [@Bambang-Saputra](https://github.com/Bambang-Saputra) |
| Yovan Winardo | [@K4van](https://github.com/K4van) |

---

## Links

| Type | Link |
|---|---|
| App (live) | _coming soon_ |
| Models | https://huggingface.co/ReefScanID/reefscan-id-models |
| Repository | https://github.com/GilbertOwen/reefscan-id |
| Team handoff: decisions, results, rules | [docs/handoff.md](docs/handoff.md) |
| App details | [app/README.md](app/README.md) |
| Data licences | [docs/data-licenses.md](docs/data-licenses.md) |
| Report | _coming soon_ |

## AI usage

AI assistance is recorded in the team's AI usage log, which is kept outside this repository.

---

<p align="center"><sub>ReefScan-ID · COMP6826001 Deep Learning · BINUS University · 2026</sub></p>
