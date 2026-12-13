# Panduan kerja Vertex

Instruksi ini berlaku untuk seluruh repo. Vertex menjalankan mesin pricing dan overbooking dalam TypeScript murni. Pertahankan kompatibilitas dengan browser dan Node.js.

## Sebelum mengedit

1. Periksa `git status --short`, `package.json`, dan pengujian yang mencakup perilaku terkait. Pertahankan perubahan lokal pengguna.
2. Untuk perubahan model, baca *Quadratic Pricing Overbooking Model.pdf* dan *Vertex Idea.md* dari konteks proyek. Jika salah satu sumber belum tersedia, sebutkan bagian yang belum bisa diverifikasi sebelum mengubah formulasi. Minta arahan jika sumber dan implementasi berbeda.
3. Pertahankan persamaan, batas kendala, dan parameter acuan kecuali pengguna secara eksplisit meminta perubahan. Minta persetujuan sebelum menambah paket, mengubah dependensi, konfigurasi build atau CI, maupun menghapus berkas yang ada.

## Peta kode

| Lokasi | Tanggung jawab |
| --- | --- |
| `src/model/index.ts` | API publik mesin untuk aplikasi, pipeline dan benchmark |
| `src/model/types.ts` | Kontrak publik, kode validasi, dan `ModelError` |
| `src/model/decimal.ts` | Aritmetika desimal untuk ambang permintaan dan kisi |
| `src/model/grid.ts` | Indeks harga, batas kuota, pemeriksaan ukuran dan presisi kisi |
| `src/model/validation.ts` | Validasi parameter, keputusan manual dan ukuran tabel kehadiran |
| `src/model/distributions.ts` | Ekor normal, massa penjualan diskret, dan tabel kehadiran bersyarat |
| `src/model/evaluate.ts` | Evaluasi manual dan akumulasi momen per harga |
| `src/model/optimize.ts` | Penyaringan kandidat, pemilihan skor, dan pembanding tanpa overbooking |
| `src/data/presets.ts` | Versi model, unit, preset PDF, dan contoh tekanan |
| `src/pipeline/compare.ts` | Menyusun laporan tiga kebijakan dari input dengan skenario tekanan |
| `src/cli/reproduce.ts` | Memilih preset dan menulis laporan JSON ke stdout |

Jaga arah dependensi dari CLI ke pipeline, lalu ke API model. Modul model hanya mengimpor sesama modul model. Modul internal memakai impor langsung untuk menghindari siklus melalui index.ts. Letakkan pembacaan data, koordinat grafik dan pembulatan tampilan di luar mesin. Pertahankan jalur impor lama selama masih digunakan.

Gunakan TypeScript strict, impor ESM dengan ekstensi `.ts`, serta `import type` untuk tipe. Gunakan bahasa Inggris untuk nama dan komentar kode. Jaga `src/model/` dan `src/data/` bebas dari React, DOM, API khusus Node, dan pustaka statistik eksternal.

## Aturan perhitungan

- Pakai jumlah tiket terjual bulat yang sama untuk pendapatan dan jumlah percobaan binomial. PDF membulatkan penjualan pada tahap kehadiran. Repo ini juga menerapkan pembulatan pada pendapatan. Pertahankan perbedaan tersebut dalam pengujian acuan.
- Hitung biaya variabel untuk semua yang datang. Kenakan penalti linear dan kuadratik hanya pada jumlah peserta di atas kapasitas. Kuota nol tetap menanggung biaya tetap.
- Gunakan `prepareEvaluator` untuk kedua jalur evaluasi. Bangun tabel kehadiran satu kali per tingkat kehadiran yang berbeda dalam satu optimasi. Pertahankan cabang deterministik untuk simpangan permintaan nol dan peluang hadir satu.
- Bentuk kisi dari kelipatan bilangan bulat pada skala desimal bersama. Evaluasi manual menerima harga dalam rentang operasi meskipun harga berada di antara titik kisi.
- Bandingkan probabilitas mentah dengan ambang menggunakan `<=`. Mode tekanan memerlukan kedua kendala terpenuhi. Hitung skor dari skenario dasar untuk kedua mode.
- Terapkan toleransi absolut `1e-9` terhadap skor maksimum global. Pilih kuota terkecil, lalu harga terendah. Gunakan pembanding dengan kuota paling tinggi sebesar kapasitas fisik.

## Pengujian

Gunakan Node.js 24. Jalankan `npm ci` pada checkout baru. Mulai perubahan perilaku dengan kasus uji yang mereproduksi masalah. Repo ini memakai `node:test` dan `node:assert/strict`.

| Perintah | Kapan digunakan |
| --- | --- |
| `node --test tests/model.test.ts` | Memeriksa distribusi, evaluator, dan optimasi |
| `node --test tests/validation.test.ts` | Memeriksa batas input, kode kesalahan, dan ukuran kisi |
| `node --test tests/architecture.test.ts tests/reproduce.test.ts` | Memeriksa isolasi mesin dan konsistensi laporan JSON |
| `npm run --silent reproduce` | Menghasilkan ulang tiga kebijakan README beserta input dan versi |
| `npm run typecheck` dan `npm test` | Sebelum menyerahkan perubahan kode |
| `npm run benchmark` | Setelah mengubah distribusi, iterasi kisi, atau batas kinerja |

Bandingkan hasil dengan tabel [README](README.md). Periksa kesamaan persis antara hasil optimasi dan evaluasi manual. Untuk perubahan numerik, uji pula kuota nol, kedua batas harga, permintaan deterministik, ambang risiko tepat dan sedikit terlampaui, serta varians melalui enumerasi kecil. Saat melaporkan benchmark, sertakan runtime, ukuran kisi, median, dan p95.

## Integrasi Cassandra Suite

Repo ini berisi mesin mandiri dengan pencarian menyeluruh. Sebelum mengerjakan integrasi, periksa struktur repo host, konfigurasi Vitest, dan cara `ToolsDesktop.tsx` serta `FolderModal.tsx` membuka jendela. Tandai lokasi yang belum diverifikasi.

Untuk tugas integrasi, gunakan target `src/tools/vertex.ts`, `src/tools/vertex.test.ts`, dan `src/tools/VertexTool.tsx` di host. Tempatkan UI berbahasa Inggris di Model Tools (`data-folder="models"`). Gunakan TypeScript murni untuk simulasi. Gunakan ulang angka acak yang sama pada 1.000 sampai 2.000 iterasi Monte Carlo per evaluasi selama sesi slider. Untuk pencarian dua tahap, saring kisi awal 25 × 25 berdasarkan batas risiko lalu perhalus pencarian di sekitar kandidat terbaik. Bandingkan hasil pendekatan dengan mesin eksak pada preset yang sama.

Periksa skrip host sebelum menjalankan lint dan build. Di repo ini, `tsc` memakai `noEmit` dan skrip npm mencakup pemeriksaan tipe, tes, serta benchmark. Saat menyiapkan commit, pilih berkas secara eksplisit agar `node_modules/` tetap lokal.
