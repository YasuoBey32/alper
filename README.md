# ⬡ ALPER

**Gerçek zamanlı küresel istihbarat paneli.** Canlı uçak takibi, 17.000+ CCTV kamera, deprem, yangın, çatışma bölgeleri, uydular, siber saldırı haritası ve 7/24 haber yayınları tek bir GPU hızlandırmalı 3D haritada. Hacker temalı arayüz, radar ekranı ve canlı hava radarı ile.

![ALPER radar](docs/alper/radar.png)

## ✨ Özellikler

- 🛰️ **3D dünya haritası**: uydu, harita ve 3D arazi görünümleri
- ✈️ **Canlı uçak takibi**: ticari, özel, jet ve askeri uçuşlar (ADS-B / OpenSky)
- 📡 **RADAR ekranı**: harita merkezindeki uçakları dönen radar taramasında gösterir; 50 / 100 / 250 / 500 km menzil, askeri hedefler kırmızı
- 🌧️ **Hava radarı**: RainViewer'ın ücretsiz, anahtarsız küresel yağış radarı; 5 dakikada bir yenilenir
- 📹 **17.000+ canlı CCTV** kamera, önizlemeleriyle
- 🌋 Deprem, yangın, hava olayları, radyasyon, GPS karıştırma
- 🚢 Gemi trafiği, denizaltı kabloları, uydular
- 🛡️ Siber saldırılar, internet kesintileri, zararlı yazılım akışları
- 📰 7/24 canlı haber yayınları ve küresel olay akışı
- 🤖 OI asistanı (isteğe bağlı yapay zekâ anahtarıyla)
- 🖤 Hacker arayüzü: siyah zemin, neon yeşil, kan kırmızısı, CRT tarama çizgileri, glitch logo, Matrix açılış ekranı

## 🚀 Kurulum

Gereksinim: [Node.js 20+](https://nodejs.org) ve [Git](https://git-scm.com)

```bash
git clone https://github.com/YasuoBey32/alper.git
cd alper
npm install
npm run dev
```

Tarayıcıda aç: **http://localhost:3000**

Çoğu katman API anahtarı olmadan çalışır. İsteğe bağlı anahtarlar (OpenSky, NASA FIRMS, Cloudflare Radar, yapay zekâ vb.) için `.env.example` dosyasını `.env` olarak kopyalayıp doldur.

Kalıcı (hızlı) çalıştırmak için:

```bash
npm run build
npm start
```

## 🕹️ Nasıl Kullanılır?

| Ne | Nasıl |
|---|---|
| Katmanları aç/kapa | Soldaki ikon çubuğu: Havacılık, Deniz, Uydu, CCTV, Hava, Tehditler… her grubun içinden katman seç |
| **RADAR** | Sağ üstteki kırmızı **RADAR** butonu. Haritayı istediğin bölgeye kaydır, radar o bölgenin merkezini tarar. Menzili 50–500 km arası seç. Paneli sürükleyip taşıyabilirsin |
| **Hava radarı** | Radar panelindeki **HAVA RADARI** butonu ya da katman panelinde *Weather Radar* |
| Görünüm | Sol alttaki **3D / 2D** ve **MAP / SAT** düğmeleri |
| Bir noktayı incele | Haritadaki uçak, gemi, kamera ya da olaya dokun / tıkla |
| Arama | Sağ çubuktaki büyüteç |
| Dil | Üstteki **EN / TR** |
| Geliştirici | Sağ üstteki **GELİŞTİRİCİ** butonu |
| Kısayollar | `?` tüm kısayollar · `F` tam ekran · `R` görünümü sıfırla |

## 📱 Android Uygulaması (APK)

`ALPER.apk` paneli telefonda tam ekran açar. Panel bir sunucuda çalıştığı için uygulama bir sunucu adresine bağlanır:

1. Bilgisayarında projeyi çalıştır: `npm run dev`
2. Telefon ile bilgisayar aynı Wi-Fi ağında olsun.
3. Bilgisayarının yerel IP adresini bul (Windows: `ipconfig`, Mac/Linux: `ip a`), örn. `192.168.1.5`.
4. Uygulamayı aç, adrese `192.168.1.5:3000` yaz ve **BAĞLAN**'a bas.
5. Paneli internette yayınladıysan (Vercel vb.) direkt o adresi yazabilirsin.

Sunucuyu değiştirmek için uygulamada geri tuşuna bas. APK indirme: [yusufalper.com.tr/alper](https://yusufalper.com.tr/alper/) · [GitHub Releases](https://github.com/YasuoBey32/alper/releases)

## 🛠️ Sorun Giderme

- **Harita gelmiyor:** internet bağlantını kontrol et, sayfayı yenile. Kurumsal ağlar harita karolarını engelleyebilir.
- **Uçak yok:** Havacılık katmanlarını aç ya da RADAR'ı aç (otomatik açar). Ücretsiz kaynaklar yoğun saatlerde sınırlı veri verebilir; `.env` içine OpenSky hesabı eklemek veriyi artırır.
- **`npm install` hatası:** Node.js sürümünün 20 veya üstü olduğundan emin ol (`node -v`).
- **Telefondan bağlanamıyorum:** iki cihaz aynı ağda mı, bilgisayarın güvenlik duvarı 3000 portuna izin veriyor mu kontrol et.

## 📱 Sadece telefonla (Termux)

Bilgisayar olmadan ALPER'i telefonunda sunucu olarak çalıştırabilirsin (ilk kurulum 10–15 dk, ~3 GB).

1. Termux'u **F-Droid**'den kur.
2. Termux'ta:
   ```bash
   termux-change-repo
   pkg update -y && pkg upgrade -y
   pkg install -y python proot-distro
   proot-distro install ubuntu
   proot-distro login ubuntu
   ```
3. Ubuntu içinde:
   ```bash
   apt update && apt install -y git nodejs npm
   node -v   # 20'den küçükse: npm install -g n && n 22 && hash -r
   git clone https://github.com/YasuoBey32/alper.git
   cd alper && npm install && npm run build && npm start
   ```
4. Chrome'da `localhost:3000` ya da ALPER APK'da `127.0.0.1`.
5. Kısayol (Termux ekranında): 
   ```bash
   echo "alias alper='proot-distro login ubuntu -- bash -c \"cd ~/alper && npm start\"'" >> ~/.bashrc && source ~/.bashrc
   ```
   Sonra her seferinde sadece `alper` yaz.

## 👨‍💻 Geliştirici

**Yusuf Alper** — Siber Güvenlik & Donanım Ar-Ge

- 🌐 [www.yusufalper.com.tr](https://www.yusufalper.com.tr)
- 🐙 [github.com/YasuoBey32](https://github.com/YasuoBey32)
- 📸 [instagram.com/yyusufalp32](https://www.instagram.com/yyusufalp32)
- ✈️ [t.me/yyusufalp32](https://t.me/yyusufalp32)

> ALPER, [simplifaisoul](https://github.com/simplifaisoul) tarafından geliştirilen açık kaynak [OSIRIS](https://github.com/simplifaisoul/osiris) projesi temel alınarak kişiselleştirilmiştir (MIT Lisansı). Orijinal telif bildirimi `LICENSE` dosyasında korunmuştur.

---

### Open Source Intelligence & Reconnaissance Integrated System

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![MapLibre](https://img.shields.io/badge/MapLibre_GL-GPU_Rendered-396CB2?style=for-the-badge)](https://maplibre.org)
[![License](https://img.shields.io/badge/License-MIT-00FF9C?style=for-the-badge)](LICENSE)

**A real-time global intelligence dashboard that aggregates live flight tracking, CCTV networks, earthquake monitoring, conflict zone mapping, and 24/7 news feeds into a single GPU-accelerated interface.**

[Report Bug](https://github.com/YasuoBey32/alper/issues) · [Request Feature](https://github.com/YasuoBey32/alper/issues)

</div>

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/taiwan-cctv.jpg" alt="OSIRIS over Taipei on the Night map, with live traffic-camera previews pinned across the city and the Longmen Building rooftop feed open" width="100%">
  <br><sub><b>Taiwan</b> — Taipei's public traffic cameras streaming live on the Night map, one feed open full-size</sub>
</p>

<p align="center">
  <img src="docs/screenshots/seoul-live-cctv.jpg" alt="OSIRIS over Seoul in 3D terrain around Namsan Tower, with live CCTV previews and the Cheonggyecheon feed open" width="100%">
  <br><sub><b>Seoul</b> — live CCTV in 3D terrain around Namsan Tower, with the Cheonggyecheon feed playing</sub>
</p>

<p align="center">
  <img src="docs/screenshots/save-an-area.jpg" alt="A drawn area over mountain terrain in OSIRIS, with the live cameras inside it and the Drawing Tools panel showing the saved area" width="100%">
  <br><sub><b>Save an Area</b> — draw a region and OSIRIS finds every camera inside it, ready to export as GeoJSON</sub>
</p>

---

## Overview

Osiris is a production-grade OSINT platform that provides situational awareness across multiple intelligence domains. Built with Next.js 16 and MapLibre GL, every data point is rendered via WebGL for 60fps performance even with thousands of concurrent entities on-screen.

### Key Capabilities

| Domain | Data Points | Sources |
|--------|------------|---------|
| **Aviation** | Commercial, Private, Military, Jets | OpenSky Network |
| **Maritime** | 39 Global Ports, 10 Chokepoints | Static Naval Intel |
| **CCTV** | 17,000+ Cameras | TfL, WSDOT, Caltrans, ODOT, MDOT, HK Transport Dept, Taiwan THB, NZTA, Rijkswaterstaat, [Public Webcams](#acknowledgements) + more |
| **Seismic** | Real-time M2.5+ | USGS Earthquake API |
| **Fires** | Active Hotspots | NASA FIRMS |
| **News** | 24/7 Live Streams | 23 Global Broadcasters |
| **Weather** | Severe Events | NASA EONET |
| **Space** | Solar Weather, Satellites | NOAA SWPC, N2YO |
| **Cyber** | CVE Threats, Vulnerability Scanning | NVD, Custom Scanner |
| **Conflict** | 13 Active Zones | Static OSINT Intel |
| **Crypto** | BTC + ETH Wallet Tracing, OFAC SDN Match | blockstream.info, Blockscout, OpenSanctions |
| **Sanctions** | Person / Org / Vessel SDN Search | OpenSanctions (US OFAC SDN mirror) |
| **Telegram OSINT** | Geoparsed Posts from Public Channels | `t.me/s/<channel>` web preview |

---

## Architecture

```
┌─────────────────────────────────────────────────┐
│                  OSIRIS CLIENT                   │
│  ┌──────────┐  ┌──────────┐  ┌───────────────┐ │
│  │ MapLibre  │  │  HUD     │  │  RECON Toolkit│ │
│  │  GL (GPU) │  │ Panels   │  │  Port Scan    │ │
│  │  WebGL    │  │ Layers   │  │  DNS / WHOIS  │ │
│  │  Render   │  │ Controls │  │  Vuln Scanner │ │
│  └──────────┘  └──────────┘  └───────────────┘ │
├─────────────────────────────────────────────────┤
│               NEXT.JS API ROUTES                 │
│  /api/flights         /api/earthquakes          │
│  /api/cctv            /api/news                 │
│  /api/fires           /api/maritime             │
│  /api/gdelt           /api/satellites           │
│  /api/weather         /api/scanner              │
│  /api/sentinel        /api/telegram-feed        │
│  /api/osint/*  (whois, dns, ip, cve, sanctions, │
│                 crypto, sweep, threats, …)      │
├─────────────────────────────────────────────────┤
│              EXTERNAL DATA SOURCES               │
│  OpenSky · USGS · NASA · NOAA · TfL · NVD      │
│  GDACS · EONET · FIRMS · N2YO · RSS Feeds      │
│  blockstream.info · Blockscout · OpenSanctions  │
│  t.me public previews                            │
└─────────────────────────────────────────────────┘
```

---

## Features

### Intelligence Layers
- **16 toggleable data layers** with real-time entity counts
- **GPU-accelerated rendering** — all map data rendered via WebGL, not DOM
- **Progressive loading** — data fetched on-demand when layers are activated
- **Viewport-aware** — only loads relevant data for the visible region

### OI — a prediction engine (bring your own key)
**OI Assist**: talk to the map (press O). Ask in words, typed or spoken, and OI flies you there, switches the layers on, finds what is live (flights, military aircraft, ships, quakes, fires, weather, news, cameras, satellites), marks it on the globe in cyan with the area it searched, lists it in cards you can click through, reads the markets, opens panels and starts forecasts, all on your own model key.

**OI Forecast**: a prediction engine inspired by the community-made [Pythia](https://github.com/jangles-byte/Pythia) and by [MiroFish](https://github.com/666ghj/MiroFish). From Pythia comes the idea of forecasting from the live world OSIRIS already watches; from MiroFish, the method: cast the actors who shape an outcome and play them against each other in parallel simulated worlds. Ask a question and OI researches it from sources you can check (news, prices, prediction markets and the live feeds), runs the worlds, and has a report agent weigh the result against the crowd's price and a statistical baseline before it writes a calibrated forecast, every claim linked to its source. The whole run plays out on the globe as it happens.
- **Your own data**: add files (CSV, JSON, Markdown, text, logs, web pages) or paste up to 100,000 characters. The world model reads it once; or have every actor read it in every period, and quote it. The extra input tokens are shown before you run, on your own key.
- **Your own key**: OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, DeepSeek, xAI, Mistral or Qwen. Kept in your browser, sent per request in a header, never stored on the server.
- **REST API** under `/api/oi` with live Server-Sent Events, and an **MCP server** at `/api/mcp` so agents such as Hermes, Claude and Cursor can run predictions, steer them and read OSIRIS intelligence. See [the docs](https://osirisai.live/docs#oi).

### Texas CCTV
Public TxDOT ITS snapshots are integrated with the existing camera markers, preview grid and viewer. Use `/api/cctv?region=texas` for Texas only; global and Texas location queries include the same source. District inventories are cached independently, with stale data retained during outages. Availability varies by district and camera; these are refreshing JPEG snapshots, not video streams.

Source: [TxDOT ITS](https://its.txdot.gov/its/District/DAL/cameras).

Run `npm test` for offline checks or `RUN_LIVE_TESTS=1 npx vitest run src/app/api/cctv/texas.test.ts` to check the public Texas inventory.

### RECON Toolkit
- **Port Scanner** — TCP connect scan with service fingerprinting
- **DNS Lookup** — Full record resolution (A, AAAA, MX, NS, TXT, CNAME)
- **WHOIS** — Domain/IP registration data (auto-cross-checked against OFAC SDN)
- **SSL/TLS Inspector** — Certificate chain analysis
- **IP Intelligence** — Geolocation, ASN, threat reputation (auto-cross-checked against OFAC SDN)
- **Vulnerability Scanner** — CVE lookup against NVD database
- **Crypto Wallet Trace** — BTC + ETH lookup (balance, tx history, OFAC SDN sanctions flag)
- **OFAC Sanctions Search** — query persons, organizations, vessels and aircraft against the US OFAC SDN list

### Live Broadcast Network
- **23 live 24/7 news streams** from global broadcasters
- Click any news dot on the map to open the live stream
- Feeds from NBC, CBS, ABC, Sky News, Al Jazeera, France 24, NHK, WION, and more

### Telegram OSINT Layer
- **Public-channel feed** scraped from the unauthenticated `t.me/s/<channel>` web preview — no Bot API token, no MTProto
- Default curated set of 5 channels (EN + RU/UA war reporting), overridable via `OSIRIS_TELEGRAM_CHANNELS`
- Posts are geoparsed against a multilingual place dictionary (EN + Cyrillic + Arabic) and plotted on the map
- Click any cyan dot to read the post and jump to the original on Telegram

### Crypto Wallet Intelligence
- **BTC** lookups via [blockstream.info](https://blockstream.info) (Esplora API, keyless)
- **ETH** lookups via [Blockscout](https://github.com/blockscout/blockscout)'s public ETH instance (`eth.blockscout.com`, keyless)
- Every lookup is cross-checked against the OFAC SDN sanctioned-address list (mirrored from [`0xB10C/ofac-sanctioned-digital-currency-addresses`](https://github.com/0xB10C/ofac-sanctioned-digital-currency-addresses))
- Sanctioned wallets surface a red **SANCTIONED — OFAC SDN** badge in the RECON panel

### OFAC SDN Cross-Check
- Standalone `SANCTIONS` tab in the RECON toolkit — full-text search across persons, organisations, vessels and aircraft
- WHOIS and IP-intel routes auto-cross-check registrant / ASN-owner names against the SDN list and surface an inline alert
- Data sourced from [OpenSanctions](https://www.opensanctions.org) (CC-BY 4.0) — keyless, ~7 MB cached in-memory for 24h

### Conflict Zone Monitoring
- **13 active conflict/tension zones** with severity-coded warning markers
- Active Wars: Ukraine, Gaza, Sudan, Myanmar, DRC, Yemen
- High Tension: Syria, Lebanon, Sahel, Somalia, Red Sea
- Elevated: Taiwan Strait, Korean DMZ

### Performance Optimized
- **75% reduction in edge requests** vs initial release
- Aggressive polling relaxation (15-30 min intervals for stable data)
- Static data served from memory (zero external API calls for news feeds)
- `layerFetchedRef` prevents duplicate API requests

---

## Quick Start

```bash
git clone https://github.com/YasuoBey32/alper.git
cd alper
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Docker / Self-Hosting

```bash
git clone https://github.com/YasuoBey32/alper.git
cd alper
cp .env.template .env     # optional — configure keys / port
docker compose up -d
```

Open [http://localhost:3000](http://localhost:3000). The image is a multi-stage
`node:22-alpine` standalone build (~220 MB, non-root). The compose file also
carries CasaOS app metadata (`x-casaos:`) for one-click install on
[CasaOS](https://casaos.io). See **[DOCKER.md](DOCKER.md)** for the full Docker,
CasaOS and API-key guide.


> Without `SCANNER_URL`/`SCANNER_KEY` the RECON toolkit returns `503`; every
> other layer works out of the box. `.env` is gitignored — only the template is committed.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript 5 |
| Map Engine | MapLibre GL JS (WebGL) |
| Animations | Framer Motion |
| Icons | Lucide React |
| Styling | Custom CSS Design System |
| Deployment | Vercel Edge Network |

---

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `F` | Toggle flight layers |
| `E` | Toggle earthquakes |
| `S` | Toggle satellites |
| `D` | Toggle day/night cycle |
| `Escape` | Close panels |

---

## Acknowledgements

**Public webcams** — the cameras in this layer are open data: each one is broadcast
publicly by whoever runs it, on their own site or their own channel. What the web
lacked was a catalogue of them.

[bekijkhet.nu](https://www.bekijkhet.nu/) is that catalogue, and it is the basis for
every camera in the layer. Bram and Annelies have kept it by hand since 2012, and
without their index these cameras would still be scattered across several hundred
unrelated sites with no way to find them.

OSIRIS links every one of them straight through to the operator who runs it, which is
also how bekijkhet.nu asks to be read.

**OI** — the method behind OI follows [MiroFish](https://github.com/666ghj/MiroFish),
the open-source swarm-intelligence prediction engine: seed a parallel world from real
material, populate it with agents, let them interact while variables are injected, and
hand the simulation to a report agent. OSIRIS rebuilds that method natively for its own
feeds and globe; no MiroFish code is used.

---

## License

MIT — see [LICENSE](LICENSE) for details.

---

<div align="center">

