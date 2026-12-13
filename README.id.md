# Vertex

[English](README.md) · **Bahasa Indonesia**

Vertex menghitung harga tiket dan kuota penjualan untuk satu acara berkapasitas tetap. Mesin TypeScript ini membandingkan keuntungan menjual tiket tambahan dengan risiko jumlah peserta yang datang melebihi kapasitas.

## Contoh acara dengan 100 kursi

Pada contoh ini, setiap pembeli punya peluang hadir 88%. Penyelenggara membatasi peluang kelebihan kapasitas hingga 5%. Apa yang terjadi jika peluang hadir naik menjadi 93%?

| Kebijakan | Harga | Kuota | Ekspektasi profit | Risiko pada 88% | Risiko pada 93% |
| --- | ---: | ---: | ---: | ---: | ---: |
| Batasi kuota pada kapasitas | 111 | 100 | 5.164,95 | 0% | 0% |
| Terapkan batas risiko pada 88% | 107 | 112 | 5.235,70 | 2,27% | 9,92% |
| Terapkan batas risiko pada kedua skenario | 108 | 107 | 5.220,70 | 0,25% | 4,73% |

Pada kuota 112, risiko mencapai 9,92% dalam skenario tekanan. Dengan menerapkan batas 5% pada kedua skenario, penyelenggara mengurangi kuota sebanyak lima tiket dan menaikkan harga satu satuan. Ekspektasi profit pada kondisi dasar turun 15,00 satuan.

Angka ini berasal dari [preset simulasi](src/data/presets.ts). Tingkat kehadiran 93% merupakan asumsi uji. Semua nilai uang memakai satuan moneter yang sama.

## Jalankan contoh

Gunakan Node.js 24 dan npm. Dari direktori utama repo, jalankan `npm ci`, lalu buka `node` dan tempel kode berikut.

```js
const { STRESS_EXAMPLE } = await import("./src/data/presets.ts");
const { evaluateScenario } = await import("./src/model/evaluate.ts");
const { optimizeScenario } = await import("./src/model/optimize.ts");

const input = { ...STRESS_EXAMPLE, maxOverflowProbability: 0.05 };
const manual = evaluateScenario(input, { price: 107, quota: 112 });
const base = optimizeScenario(input, "base");
const stress = optimizeScenario(input, "stress");

console.table([base.withoutOverbooking, base.best, stress.best]);
console.log(manual.baseFeasible, manual.stressFeasible); // true false
```

Untuk mencoba acara lain, ubah parameter pada `input`. Masukkan persentase sebagai proporsi. Misalnya, gunakan `0.05` untuk batas risiko 5%. Lihat [tipe masukan dan hasil](src/model/types.ts) untuk daftar lengkap.

## Cara membaca hasil

- `evaluateScenario` menghitung satu keputusan. Jika risiko melampaui ambang, Anda tetap bisa memeriksa hasil dan penanda kelayakannya. Masukan yang tidak valid memicu `ModelError` dengan properti `code` dan `field`.
- `optimizeScenario` memeriksa seluruh pasangan harga dan kuota pada kisi. Mode `base` membatasi risiko dasar. Mode `stress` juga membatasi risiko pada `stressShowUpRate`. Keduanya memilih skor dasar tertinggi.
- `scoreJ` adalah ekspektasi profit dikurangi `riskAversion` kali varians profit. Gunakan `expectedProfit` untuk melihat nilai rata-rata profit dan `profitStdDev` untuk mengukur variasinya.
- `baseRisk` mengukur peluang setidaknya satu orang melebihi kapasitas. `expectedOverflow` mengukur rata-rata jumlah peserta yang melampaui kapasitas per acara.

## Batas model

Vertex memakai satu harga selama periode penjualan. Permintaan rata-rata sebelum pemotongan turun secara linear terhadap harga. Gunakan rentang harga yang sesuai dengan asumsi tersebut. Harga maksimum harus lebih rendah dari `demandIntercept / priceSensitivity` dan tepat berada pada kisi.

Mesin membulatkan permintaan ke bawah dan membatasi penjualan sesuai kuota. Semua tiket terjual menghasilkan pendapatan penuh. Setiap pembeli hadir secara independen dengan peluang yang sama. Jika pembeli sering datang atau batal bersama, risiko aktual dapat berbeda dari hasil simulasi.

Mesin menghitung probabilitas dari distribusi normal dan binomial secara langsung. Preset mencakup 17.061 pasangan. Batas implementasi saat ini sebesar 200.000 pasangan per optimasi dan 1.000 tiket per kuota.

## Verifikasi

| Perintah | Fungsi |
| --- | --- |
| `npm run typecheck` | Memeriksa tipe TypeScript tanpa menghasilkan berkas JavaScript |
| `npm test` | Menguji hasil acuan, stabilitas numerik, dan validasi masukan |
| `npm run benchmark` | Mengukur median dan persentil ke-95 waktu optimasi |

Lihat [AGENTS.md](AGENTS.md) untuk panduan perubahan mesin dan pengujian regresi.
