# Tarkam: RT 03 vs RT 01 — Sepak Bola Kampung

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Ranger-putih/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Ranger-putih/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Game sepak bola 2D original: RT 03, tim underdog kampung, menantang juara bertahan RT 01 di lapangan kampung bawah lampu sorot, disaksikan penonton di pinggir lapangan. Pertandingan 2 menit, jam berjalan dari 00:00 sampai 90:00, lalu layar full-time dengan skor akhir.

## Cara main

- **WASD / tombol panah** — gerakkan pemain bergaris emas (otomatis ganti ke pemain terdekat bola)
- **Spasi / K** — umpan ke rekan yang terbuka
- **Klik mouse** — umpan ke arah titik yang diklik
- **X / J** — tembak ke gawang (bola melambung)
- **Shift** — sprint (pakai stamina; habis berarti pelan)
- **P / Esc** — jeda
- **Spasi / klik** — kick-off dan main lagi setelah full-time

## Yang ada di dalam game

- Lapangan lengkap dengan garis, lingkaran tengah, kotak penalti, dan dua gawang berjaring
- Dua tim 5 lawan 5 dengan kit terbaca (RT 03 hijau, RT 01 merah), kiper, bek, dan penyerang
- Umpan yang mengalir ke rekan, tembakan yang melambung, dan bola yang memantul
- Stamina sprint: kejar bola terus-terusan membuat pemain kehabisan napas
- AI kawan yang membuka ruang, AI lawan yang pressing, dan kiper yang menjaga garis gawang
- Penonton pinggir lapangan yang melompat dan bersorak saat gol, plus banner GOOOL!
- Papan skor dengan jam pertandingan yang berjalan sampai full-time

## Jalankan lokal

```sh
node serve.ts
# buka http://localhost:8080
```

Tanpa library eksternal dan tanpa network request — semua file statis di `game/`, semua aset digambar dengan canvas.

## Struktur

- `game/index.html` — halaman game
- `game/src/config.js` — semua angka, tim, dan warna
- `game/src/world.js` — aturan main: fisika bola, umpan, tembak, stamina, AI, gol, jam
- `game/src/render.js` — semua gambar: lapangan, pemain, penonton, papan skor
- `game/src/input.js` — keyboard + mouse
- `game/src/shots.js` — adegan screenshot (kick-off, serangan, gol, full-time)
- `game/src/random.js` — angka acak berseed
- `game/src/main.js` — loop game dan mode screenshot/self-test
- `main.ts` — build dossier untuk make.fun
- `serve.ts` — server statis lokal
