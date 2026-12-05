<div align="center">

# 🚦 V2I SMART INTERSECTION // Digital Twin & HIL Control Center
### Real-Time Web Serial API Traffic Simulation, Emergency Green Corridor Preemption & Arduino UNO Hardware-in-the-Loop Telemetry

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![React 18 + TypeScript](https://img.shields.io/badge/Frontend-React%2018%20%2B%20TypeScript-3178C6.svg?logo=react&logoColor=white)](package.json)
[![Vite + Tailwind v4](https://img.shields.io/badge/Build-Vite%206%20%2B%20Tailwind%20CSS%20v4-38BDF8.svg?logo=vite&logoColor=white)](vite.config.ts)
[![HTML5 Canvas 60 FPS](https://img.shields.io/badge/Simulation-HTML5%20Canvas%2060%20FPS-10B981.svg)](src/components/IntersectionCanvas.tsx)
[![Web Serial API](https://img.shields.io/badge/Protocol-Web%20Serial%20%40%209600%20Baud-F59E0B.svg)](src/services/serialProtocol.ts)
[![Arduino UNO + HC-06](https://img.shields.io/badge/Hardware-Arduino%20UNO%20%2B%20HC--06-00979D.svg?logo=arduino&logoColor=white)](#-hardware--serial-protocol)
[![Simulation Ready](https://img.shields.io/badge/Offline%20Demo-Zero%20Hardware%20Ready-22C55E.svg)](#-quick-start)
[![GitHub Stars](https://img.shields.io/github/stars/mehmetmustafakinali/v2i-smart-intersection?style=social)](https://github.com/mehmetmustafakinali/v2i-smart-intersection)

**Bridge a physical Arduino UNO traffic signal rig directly into a browser-based 60 FPS 2D Digital Twin.** V2I Smart Intersection connects over the native **Web Serial API** at `9600 Baud` (with zero backend proxy required) to mirror physical traffic LEDs, enforce safe `NORMAL → CLEARING → ALL_RED → EMERGENCY` preemption transitions, dynamically clear multi-lane traffic for incoming ambulances, and log bidirectional `TX/RX` telemetry — while offering a deterministic built-in Demo State Machine when no hardware is attached.

[Hardware & Showcase](#-hardware--live-hil-showcase) • [Features](#-key-features) • [Architecture](#-system-architecture) • [State Matrix](#-v2i-preemption-state-machine) • [Serial Protocol](#-hardware--serial-protocol) • [Quick Start](#-quick-start) • [Türkçe Dokümantasyon](#-türkçe-dokümantasyon)

<br/>

<img src="assets/live-hil-setup.jpg" alt="V2I Smart Intersection Digital Twin connected to physical Arduino UNO, 6 LEDs, Buzzer and HC-06 Bluetooth breadboard" width="100%" />

</div>

---

## 🛠️ Hardware & Live HIL Showcase

<div align="center">

| 🟢 Green Corridor — Lane A (North–South) | 🟢 Green Corridor — Lane B (East–West) |
| :---: | :---: |
| <img src="assets/corridor-lane-a.jpg" alt="Live HIL — Emergency Green Corridor Active on Lane A with Northbound Ambulance" width="100%" /> | <img src="assets/corridor-lane-b.jpg" alt="Live HIL — Emergency Green Corridor Active on Lane B with Eastbound Ambulance" width="100%" /> |
| *`Canlı HIL — 9600 Baud`: Lane A green corridor active (`8.8 sn`), ambulance passing northbound with red-blue strobe blooms (`7` passed, `165.8 sn` saved)* | *`Canlı HIL — 9600 Baud`: Lane B green corridor active (`8.9 sn`), ambulance passing eastbound while Lane A traffic holds at Red (`6` passed, `154.0 sn` saved)* |

<br/>

| 🟡 Normal Adaptive Cycle — Live Hardware Sync | 🔌 Full Hardware-in-the-Loop Desk Setup |
| :---: | :---: |
| <img src="assets/normal-traffic-sync.jpg" alt="Live HIL — Normal Traffic Cycle with Lane A Yellow and Lane B Red" width="100%" /> | <img src="assets/live-hil-setup.jpg" alt="Arduino UNO + 6 LEDs + Buzzer + HC-06 Bluetooth synced to Digital Twin" width="100%" /> |
| *Normal cycle transition (`Şerit A: Yellow`, `Şerit B: Red`) — vehicles queued cleanly behind crosswalks and stop lines (`8` passed, `193.6 sn` saved)* | *Physical Arduino UNO + 6 traffic LEDs + piezo buzzer + HC-06 Bluetooth prototype linked via USB Serial to `localhost:5173`* |

</div>

---

## ✨ Key Features

* **🔌 Direct Browser-to-Arduino Web Serial Bridge (`src/services/serialProtocol.ts`):**
  * Connects natively from Chrome/Edge on `localhost` at **`9600 Baud`** — zero Python/Node bridge servers required.
  * Line-buffered UTF-8 stream reader parses `STATE,<lightA>,<lightB>,<mode>,<lane>,<remainingMs>\n` telemetry arriving every `150 ms` and on every phase transition.
  * Dispatches single-character UTF-8 commands (`A`, `B`, `N`) via `TextEncoder` and handles physical USB unplug events gracefully by reverting to Demo Mode.
* **🚦 Safe Preemption State Machine & Offline Demo Mode (`src/services/demoStateMachine.ts`):**
  * When no Arduino is attached, a deterministic `150 ms` internal state machine mirrors the exact hardware lifecycle: **`NORMAL → CLEARING → ALL_RED → EMERGENCY`**.
  * Requesting an ambulance corridor on a Red lane automatically forces a **`CLEARING`** yellow phase on the opposing lane (`2.2 s`) followed by an **`ALL_RED`** safety clearance margin (`1.5 s`) before opening the **`EMERGENCY`** green corridor (`10.0 s`).
  * Clicking **"Arduino'ya Bağlan (USB Serial)"** immediately hands 100% control over to live Arduino `STATE,...` frames.
* **🏎️ 60 FPS HiDPI 2D Canvas Digital Twin (`src/components/IntersectionCanvas.tsx`, `src/simulation/`):**
  * Dark-mode smart-city aesthetic (`#0b0f17` canvas, tactical GIS coordinate grid, 4 RSU corner blocks, crosswalks, dashed lane dividers, stop lines, and 4 corner traffic light housings synced in real time to `lightA` and `lightB`).
  * **IDM-Inspired Vehicle Physics (`trafficEngine.ts`):** Multi-class fleet (sedans, SUVs, municipal buses, and emergency ambulances) with smooth acceleration/deceleration, dynamic following gaps, brake lights, headlight beams, yellow dilemma-zone decisions, and cross-box conflict prevention.
  * **Emergency Corridor Yielding & Strobe Effects:** During `EMERGENCY`, vehicles ahead in the active corridor accelerate and pull laterally toward the shoulder/outer lane (*Rettungsgasse* behavior), animated green corridor light waves and directional chevrons pulse down the active axis, and the ambulance blasts through with alternating red-blue radial strobe blooms and volumetric headlight beams.
  * **All-Red Safety Alert:** `ALL_RED` displays a pulsing red perimeter and `"TAHLİYE / GÜVENLİK — TÜM KAVŞAK KIRMIZI"` plate at the intersection center.
* **📊 Telemetry & V2I Control Center Sidebar (`src/components/TelemetrySidebar.tsx`):**
  * **Connection & Sound Controls:** Live status badge (`Canlı HIL — 9600 Baud` vs `Demo Modu`) and an optional procedural **Web Audio API** two-tone ambulance siren (`sirenAudio.ts`) — **disabled by default** so it never clashes with the physical Arduino piezo buzzer.
  * **Live Phase Telemetry:** Turkish phase banner (`NORMAL TRAFİK`, `KAVŞAK TAHLİYESİ`, `TÜM KAVŞAK KIRMIZI`, `YEŞİL KORİDOR — ŞERİT A/B`), `tabular-nums` millisecond countdown, GPU-composited `scaleX` progress bar, and mirrored Şerit A / Şerit B signal LEDs.
  * **Manual V2I Override & Shortcuts:** Tactile controls for `ŞERİT A AMBULANS (A)`, `ŞERİT B AMBULANS (B)`, and `NORMAL MOD (N)` with global keyboard shortcuts (`A`, `B`, `N`).
  * **Live KPIs & Bidirectional Logs:** Tracks passed ambulances, estimated time saved (`sn`), active vehicle count, and average wait time (`sn`), paired with a timestamped **Event Log** and collapsible **Raw Serial Stream (`TX/RX`)** monitor.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph HW["Arduino UNO HIL Hardware"]
        LEDS["6 Traffic LEDs (Lane A R/Y/G + Lane B R/Y/G)"]
        BUZZ["Piezo Buzzer (Acoustic Alert)"]
        HC06["HC-06 Bluetooth SPP Module"]
        UNO["Arduino UNO MCU (150ms State Loop)"]
    end

    subgraph WEB["Browser V2I Control Center (React + Vite)"]
        SER["Web Serial Client (9600 Baud UTF-8)"]
        FSM["Offline Demo State Machine (150ms Tick)"]
        ENG["TrafficEngine (60 FPS Vehicle Physics)"]
        CANVAS["HTML5 Canvas Renderer (#0b0f17 HiDPI)"]
        SIDE["TelemetrySidebar + Event / TX-RX Logs"]
        AUD["Procedural Web Audio Siren (Default OFF)"]
    end

    HC06 <--> UNO
    UNO --> LEDS & BUZZ
    UNO <-->|"USB Serial 9600 Baud (STATE,... / A, B, N)"| SER
    SER -->|"Hardware Mode"| ENG & SIDE
    FSM -.->|"Fallback Demo Mode"| ENG & SIDE
    ENG --> CANVAS
    SIDE -->|"TX Commands (A / B / N)"| SER & FSM
    SIDE --> AUD
```

---

## 🚨 V2I Preemption State Machine

| `<mode>` | `<lane>` | Şerit A (`lightA`) | Şerit B (`lightB`) | Demo Duration | Digital Twin & Safety Behavior |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **`NORMAL`** | `NONE` | `G` / `Y` / `R` | `R` / `G` / `Y` | `8.0 s` Green / `2.2 s` Yellow | Standard alternating cycle; vehicles obey stop lines & yellow dilemma zones |
| **`CLEARING`** | `A` or `B` | `Y` or `R` | `R` or `Y` | `2.2 s` | Opposing lane switches to Yellow with amber center `"KAVŞAK TAHLİYESİ"` warning |
| **`ALL_RED`** | `NONE` / `A` / `B` | `R` | `R` | `1.2 s` – `1.5 s` | All-Red safety buffer with pulsing `"TAHLİYE / GÜVENLİK"` box warning |
| **`EMERGENCY`** | `A` or `B` | `G` *(if A)* / `R` | `G` *(if B)* / `R` | `10.0 s` | Animated green corridor wave + chevrons, vehicles yield aside, ambulance dispatches |

---

## 📡 Hardware & Serial Protocol

### Hardware Components
* **Microcontroller:** Arduino UNO
* **Traffic Signals:** 6× LEDs (Red / Yellow / Green for Vertical **Lane A**, Red / Yellow / Green for Horizontal **Lane B**)
* **Acoustic Alert:** Piezo Buzzer
* **Wireless Link:** HC-06 Bluetooth Module

### 1. Incoming Telemetry (`Arduino → PC`, `9600 Baud`, every `150 ms` & on state change)

Each line ends with `\n` (both `\n` and `\r\n` are supported):

```text
STATE,<lightA>,<lightB>,<mode>,<lane>,<remainingMs>
```

| Field | Allowed Values | Description |
| :--- | :--- | :--- |
| `<lightA>` | `R`, `Y`, `G` | Lane A (North–South / Vertical axis) active signal |
| `<lightB>` | `R`, `Y`, `G` | Lane B (East–West / Horizontal axis) active signal |
| `<mode>` | `NORMAL`, `CLEARING`, `ALL_RED`, `EMERGENCY` | Current controller phase |
| `<lane>` | `NONE`, `A`, `B` | Target emergency preemption corridor |
| `<remainingMs>` | Integer `>= 0` | Remaining duration of current phase in milliseconds |

**Example Frames:**
```text
STATE,G,R,NORMAL,NONE,6450
STATE,Y,R,CLEARING,B,1950
STATE,R,R,ALL_RED,B,1350
STATE,R,G,EMERGENCY,B,9850
```

### 2. Outgoing Commands (`PC → Arduino`, single UTF-8 character)

| Character | Action |
| :---: | :--- |
| **`A`** | Initiate ambulance green corridor preemption for **Lane A** (North–South) |
| **`B`** | Initiate ambulance green corridor preemption for **Lane B** (East–West) |
| **`N`** | Cancel override and return to the **Normal** traffic cycle |

---

## 🚀 Quick Start

### Prerequisites
* **Node.js** `18+` (tested on `v24.18.0`)
* **Google Chrome** or **Microsoft Edge** on `localhost` *(required for Web Serial API support)*

### Installation & Launch

```bash
# 1. Clone the repository
git clone https://github.com/mehmetmustafakinali/v2i-smart-intersection.git
cd v2i-smart-intersection

# 2. Install dependencies
npm install

# 3. Start the Vite dev server (localhost:5173)
npm run dev
```

1. Open **`http://localhost:5173/`** in Chrome or Edge.
2. **Demo Mode (No Hardware):** Runs immediately out of the box. Press <kbd>A</kbd>, <kbd>B</kbd>, or <kbd>N</kbd> (or click the V2I control buttons) to trigger the full `NORMAL → CLEARING → ALL_RED → EMERGENCY` preemption pipeline and inspect live `STATE,...` wire frames inside **Ham Serial Akışı (TX/RX)**.
3. **Live Hardware HIL Mode:** Connect your Arduino UNO via USB *(ensure Arduino IDE's Serial Monitor is closed so the port isn't locked)*, click **"Arduino'ya Bağlan (USB Serial)"**, select your COM port at `9600 Baud`, and watch the physical LEDs and 2D Digital Twin synchronize in real time.

### Production Build Check

```bash
npm run build
```

---

## ⌨️ Keyboard Shortcuts

| Key | Command Sent | Description |
| :---: | :---: | :--- |
| <kbd>A</kbd> | `A` | Trigger Emergency Green Corridor for **Lane A** (North–South) |
| <kbd>B</kbd> | `B` | Trigger Emergency Green Corridor for **Lane B** (East–West) |
| <kbd>N</kbd> | `N` | Return intersection to **Normal** traffic cycle |

---

## 📂 Project Structure

```text
v2i-smart-intersection/
├── assets/
│   ├── live-hil-setup.jpg             # Desk setup: Digital Twin + Arduino UNO + 6 LEDs + Buzzer + HC-06
│   ├── corridor-lane-a.jpg            # Live HIL: Green Corridor active on Lane A (Northbound ambulance)
│   ├── corridor-lane-b.jpg            # Live HIL: Green Corridor active on Lane B (Eastbound ambulance)
│   └── normal-traffic-sync.jpg        # Live HIL: Normal cycle Yellow/Red sync with queued traffic
├── src/
│   ├── components/
│   │   ├── IntersectionCanvas.tsx     # 60 FPS HiDPI HTML5 Canvas wrapper & HUD overlays
│   │   └── TelemetrySidebar.tsx       # Connection, Live Phase, V2I controls, KPIs & TX/RX logs
│   ├── services/
│   │   ├── serialProtocol.ts          # Web Serial API client (9600 Baud) & STATE parser
│   │   ├── demoStateMachine.ts        # Offline 150ms deterministic traffic state machine
│   │   └── sirenAudio.ts              # Optional procedural Web Audio API siren (default OFF)
│   ├── simulation/
│   │   ├── constants.ts               # Logical 900x900 geometry, vehicle specs & color palette
│   │   ├── trafficEngine.ts           # Car-following physics, stop lines & corridor yielding
│   │   └── canvasRenderer.ts          # Dark-mode roads, lights, corridor waves & vehicle rendering
│   ├── types/
│   │   ├── v2i.ts                     # Core domain types (IntersectionState, KpiStats, logs)
│   │   └── webSerial.d.ts             # TypeScript declarations for Navigator.serial
│   ├── App.tsx                        # Main application orchestration & keyboard shortcuts
│   ├── index.css                      # Tailwind CSS v4 + custom easing & reduced-motion rules
│   └── main.tsx                       # React entry point
├── index.html                         # HTML shell (Turkish locale, dark theme)
├── package.json                       # Project scripts & dependencies (React, Vite, Tailwind, Lucide)
├── tsconfig.json / tsconfig.app.json  # Strict TypeScript configuration
├── vite.config.ts                     # Vite + Tailwind v4 plugin config (localhost:5173)
├── .gitignore                         # Excludes node_modules, dist, logs, IDE files
├── LICENSE                            # MIT License
└── README.md                          # Bilingual Project Documentation (EN / TR)
```

---

## 🇹🇷 Türkçe Dokümantasyon

**Akıllı Kavşak Yönetimi — V2I Dijital İkiz (HIL) Kontrol Merkezi**, mevcut bir **Arduino UNO + 6 LED + Buzzer + HC-06 Bluetooth** donanım prototipini doğrudan tarayıcı üzerinden **Web Serial API (`9600 Baud`)** ile yöneten, 60 FPS HTML5 Canvas tabanlı gerçek zamanlı bir kavşak simülasyonu ve telemetri panelidir.

### Öne Çıkan Özellikler
* **Doğrudan Web Serial API Bağlantısı (`9600 Baud`):** Harici bir sunucu/köprü yazılıma ihtiyaç duymadan Chrome/Edge üzerinden doğrudan seri porta bağlanır; Arduino'dan 150 ms'de bir gelen `STATE,<lightA>,<lightB>,<mode>,<lane>,<remainingMs>\n` paketlerini ayrıştırır ve `A`, `B`, `N` tek karakterlik UTF-8 komutlarını iletir.
* **Kesintisiz Çevrimdışı Demo Modu:** Donanım bağlı değilken dahili `DemoStateMachine` aynı `NORMAL → CLEARING → ALL_RED → EMERGENCY` güvenlik geçişlerini simüle eder; **"Arduino'ya Bağlan (USB Serial)"** ile port seçildiği anda kontrolü tamamen donanımdan gelen paketlere devreder.
* **60 FPS 2D Kavşak Simülasyonu:** `#0b0f17` koyu tema üzerinde 4 yönlü ikişer şeritli kavşak, yaya geçitleri, kesikli şerit çizgileri, durma çizgileri, Arduino ile senkron 4 köşe trafik lambası, sedan/SUV/otobüs araç fiziği ve yeşil koridorda araçların yana açılarak kırmızı-mavi çakarlı ambulansa yol vermesi simüle edilir.
* **Sağ Telemetri & Kontrol Paneli:** Canlı faz başlıkları (`NORMAL TRAFİK`, `KAVŞAK TAHLİYESİ`, `TÜM KAVŞAK KIRMIZI`, `YEŞİL KORİDOR — ŞERİT A/B`), kalan süre geri sayımı, `A`/`B`/`N` manuel butonları ve klavye kısayolları, canlı KPI sayaçları, zaman damgalı Olay Günlüğü, açılıp kapanabilir **Ham Serial Akışı (TX/RX)** sekmesi ve Arduino buzzer'ı ile çakışmaması için varsayılan kapalı tarayıcı siren kontrolü içerir.

### Hızlı Başlangıç

```powershell
# 1. Depoyu klonlayın ve dizine girin
git clone https://github.com/mehmetmustafakinali/v2i-smart-intersection.git
cd v2i-smart-intersection

# 2. Bağımlılıkları yükleyin
npm install

# 3. Geliştirme sunucusunu başlatın
npm run dev
```

Tarayıcınızdan **`http://localhost:5173/`** adresini açarak donanım olmadan Demo Modu'nda test edebilir veya Arduino UNO'nuzu USB ile bağlayıp **Arduino'ya Bağlan (USB Serial)** butonuyla canlı HIL moduna geçebilirsiniz.

---

<div align="center">

Developed by **[Mehmet Mustafa Kınalı](https://github.com/mehmetmustafakinali)** • Released under the [MIT License](LICENSE)

</div>
