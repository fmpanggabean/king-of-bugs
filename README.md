# King of Bugs

**King of Bugs** adalah game *party* multipemain lokal (*level-builder / trap platformer*) yang dimainkan menggunakan **1 laptop sebagai layar host (proyektor)** dan **smartphone pemain sebagai controller** melalui jaringan Wi-Fi / hotspot lokal.

Pemain merancang level penuh jebakan bertema *QA & programming* di HP masing-masing, memvalidasi bahwa level tersebut bisa diselesaikan, lalu saling menyerang (*raid*) level milik pemain lain untuk merebut **Release Build** sebelum waktu habis.

---

## Referensi Template

Repositori ini dibangun menggunakan kerangka kerja **Claude Code Game Studios** (lisensi MIT) sebagai fondasi agent, skill, dan struktur dokumentasi pengembangan game:

- **Template Repository:** [https://github.com/donchitos/claude-code-game-studios](https://github.com/donchitos/claude-code-game-studios)

---

## Ringkasan PRD (Product Requirements Document)

Dokumentasi desain lengkap tersedia di [`design/game-brief.md`](design/game-brief.md) dan [`prototypes/king-of-bugs/brief.md`](prototypes/king-of-bugs/brief.md).

- **Konteks & Target:** Dirancang untuk workshop GAT BINUS (4 sesi × 20 menit, 10–40 siswa SMA) dengan 1 laptop host dan HP pemain sebagai controller di hotspot lokal.
- **Core Loop:**
  1. **Lobby:** Host menampilkan QR code & daftar pemain yang bergabung. Pemain scan QR, isi nama, dan masuk ke sesi (bot otomatis mengisi kursi kosong bila diperlukan).
  2. **Build Phase:** Pemain menyusun jebakan di grid `12×8` sesuai *budget* poin, lalu menekan **Test run** untuk membuktikan levelnya bisa dilewati sebelum bisa di-**LOCK**.
  3. **Raid Phase:** Bug berjalan otomatis dan memantul di dinding; pemain yang sedang raid menekan tombol **TAP = JUMP** (`Space`/`ArrowUp` di laptop) untuk melompat melewati jebakan dalam batas waktu 45 detik. Penonton dapat menekan **HINT!** (`H`).
  4. **Leaderboard & Debrief:** Poin diberikan untuk keberhasilan clear (+100 + bonus waktu), kegagalan raider (+50 untuk pembuat level), dan **Fair Level bonus** (+50 jika level terbukti adil/bisa diselesaikan).
- **6 Jenis Jebakan (QA & Programming):**
  - `Null Pit` (1 poin)
  - `Unit Test Spike` (1 poin)
  - `Firewall` (2 poin)
  - `Breakpoint` (2 poin)
  - `Debugger Turret` (3 poin)
  - `Garbage Collector` (3 poin)
- **Batasan (Out of Scope):** Tanpa akun/login, tanpa database permanen, tanpa kustomisasi karakter, tanpa musik kompleks (hanya SFX dasar), dan berjalan murni di LAN lokal.

---

## Tech Stack

Proyek prototipe di [`prototypes/king-of-bugs/`](prototypes/king-of-bugs/) dibuat tanpa dependensi eksternal (*zero-dependency*) agar mudah dijalankan langsung di laptop mana pun:

- **Backend / Relay Server:**
  - **Node.js** (`http`, `fs`, `os`, `path`) pada [`prototypes/king-of-bugs/server.js`](prototypes/king-of-bugs/server.js)
  - Komunikasi real-time menggunakan **Server-Sent Events (SSE)** (`/host-events`, `/events`) untuk broadcast ke host & HP, serta `POST /up` & `POST /down` (tanpa library WebSocket tambahan)
- **Frontend (Host, Controller HP, Intro, Debrief):**
  - **HTML5 Canvas** & **Vanilla JavaScript (ES6+)** ([`index.html`](prototypes/king-of-bugs/index.html), [`phone.html`](prototypes/king-of-bugs/phone.html), [`bugs.js`](prototypes/king-of-bugs/bugs.js), [`config.js`](prototypes/king-of-bugs/config.js), [`intro.html`](prototypes/king-of-bugs/intro.html), [`debrief.html`](prototypes/king-of-bugs/debrief.html))
  - **Web Audio API** untuk efek suara prosedural
  - **QR Generator lokal** ([`qr.js`](prototypes/king-of-bugs/qr.js)) untuk koneksi HP instan
- **Testing:**
  - **Node.js** (`vm`, `assert`) pada [`tests/unit/stages/stages.test.js`](tests/unit/stages/stages.test.js)

### Cara Menjalankan Secara Lokal

```bash
node prototypes/king-of-bugs/server.js
```

Lalu buka `http://localhost:3000/` di browser laptop (atau jalankan [`prototypes/king-of-bugs/run-king-of-bugs.bat`](prototypes/king-of-bugs/run-king-of-bugs.bat) di Windows).

---

## Aturan Git Flow (Wajib untuk Semua Agent)

Repositori ini memberlakukan **Git Flow** secara ketat untuk **semua agent dan model AI** (Antigravity/agy, Claude Code, Codex, Gemini, dll.). Aturan lengkap tertulis di [`AGENTS.md`](AGENTS.md) dan direferensikan oleh [`CLAUDE.md`](CLAUDE.md).

- **`master`** — Branch rilis/produksi (**terkunci di GitHub: wajib via PR, dilarang direct push**). Hanya diperbarui lewat Pull Request dari `release/*` atau `hotfix/*` disertai tag (`vX.Y.Z`).
- **`develop`** — Branch integrasi utama (**terkunci di GitHub: wajib via PR, dilarang direct push**). Hanya diperbarui lewat Pull Request dari `feature/*`, `chore/*`, `release/*`, atau `hotfix/*`.
- **`feature/<nama-kebab>` / `chore/<nama-kebab>`** — Dibuat dari `develop` untuk fitur baru, perbaikan non-darurat, refactor, atau dokumentasi. Setelah selesai, merge ke `develop` dengan `--no-ff` lalu hapus branch kerjanya.
- **`release/<versi>`** — Dibuat dari `develop` untuk persiapan rilis; setelah siap, merge `--no-ff` ke `master` (beri tag) dan `develop`.
- **`hotfix/<nama-kebab>`** — Dibuat dari `master` untuk perbaikan produksi darurat; merge `--no-ff` ke `master` (beri tag) dan `develop`.
- **Format Commit:** Wajib menggunakan [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `style:`).

---

## CI & Checklist Wajib Agent Sebelum Merge

> **Catatan:** Repositori ini belum menggunakan GitHub Actions di `.github/workflows/`. Oleh karena itu, **setiap agent wajib menjalankan seluruh checklist CI lokal berikut sebelum melakukan merge ke `develop` (atau `master`)**:

1. **Verifikasi Branch Kerja:**
   ```bash
   git branch --show-current
   ```
   Pastikan **tidak** berada di `master` atau `develop` saat membuat commit.
2. **Jalankan Unit Test:**
   ```bash
   node tests/unit/stages/stages.test.js
   ```
   Seluruh test (`retry`, kelayakan 5 stage, validasi grid `clean()`, dan pantulan dinding) wajib **lulus 100%** tanpa skip.
3. **Validasi Sintaks JavaScript (untuk file `.js` yang diubah):**
   ```bash
   node --check prototypes/king-of-bugs/server.js
   node --check prototypes/king-of-bugs/bugs.js
   node --check prototypes/king-of-bugs/config.js
   ```
4. **Cek Kebersihan Working Tree (`git status`):**
   - Pastikan tidak ada artefak sementara atau lokal yang ikut ter-stage (misalnya `tmp-chrome-*`, log lokal, atau file `.env`).
5. **Push Branch & Merge via Pull Request:**
   ```bash
   git push -u origin <nama-branch>
   gh pr create --base develop --fill
   gh pr merge --merge --delete-branch
   git checkout develop && git pull origin develop
   ```
