# Vertex

[English](#english) · [Bahasa Indonesia](#bahasa-indonesia)

## English

Vertex finds a ticket price and sales quota for a single event with a fixed number of seats. The TypeScript engine weighs the profit from selling extra tickets against the risk that more people show up than the venue can accommodate.

### A 100-seat event

Each ticket holder has an 88% chance of attending. The organizer wants to keep the probability of exceeding capacity at or below 5%. What happens if the chance of attendance rises to 93%?

| Policy | Price | Quota | Expected profit | Risk at 88% | Risk at 93% |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cap sales at capacity | 111 | 100 | 5,164.95 | 0% | 0% |
| Enforce the risk limit at 88% | 107 | 112 | 5,235.70 | 2.27% | 9.92% |
| Enforce the risk limit in both scenarios | 108 | 107 | 5,220.70 | 0.25% | 4.73% |

At a quota of 112, the risk reaches 9.92% under stress. To keep it below 5% in both scenarios, the organizer sells up to five fewer tickets and raises the price by one unit. Expected profit in the base scenario falls by 15.00 units.

These figures come from the [simulation presets](src/data/presets.ts). The 93% attendance rate is a stress test assumption. All prices, costs and profits use the same currency unit.

### Run the example

Use Node.js 24 and npm. Run `npm ci` from the repository root, start `node`, and paste the following code.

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

To try a different event, edit the parameters in `input`. Enter rates as proportions. For example, use `0.05` for a 5% risk limit. See the [input and result types](src/model/types.ts) for the full list of fields.

### Read the results

- `evaluateScenario` evaluates one decision. You can inspect its metrics and feasibility flags even if it exceeds the risk limit. Invalid inputs throw a `ModelError` with a `code` and a `field`.
- `optimizeScenario` checks every price and quota pair on the grid. In `base` mode, only the base risk must meet the limit. In `stress` mode, the risk at `stressShowUpRate` must also meet it. Both modes maximize the base scenario score.
- `scoreJ` equals expected profit minus `riskAversion` times the variance of profit. Use `expectedProfit` for the average and `profitStdDev` for the spread.
- `baseRisk` measures the probability that attendance exceeds capacity. `expectedOverflow` measures how many people exceed capacity per event on average.

### Model limits

Vertex uses one price throughout the sales period. Before truncation, mean demand falls linearly as the price rises. Choose a price range where this assumption holds. The maximum price must fall on the grid and stay below `demandIntercept / priceSensitivity`.

The engine rounds demand down to whole tickets and caps sales at the quota. Every ticket sold earns its full price. Each buyer attends independently with the same probability. If groups tend to attend or cancel together, actual risk may differ from the estimate.

Vertex computes probabilities directly from the normal and binomial distributions. The preset covers 17,061 pairs. The current implementation supports up to 200,000 pairs per optimization and a maximum quota of 1,000 tickets.

### Verification

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check TypeScript types without emitting JavaScript |
| `npm test` | Check reference results, numerical stability and input validation |
| `npm run benchmark` | Measure median and 95th percentile optimization times |

See [AGENTS.md](AGENTS.md) for guidance on engine changes and regression tests.

[Bahasa Indonesia](#bahasa-indonesia)

---

## Bahasa Indonesia

Vertex menghitung harga tiket dan kuota penjualan untuk satu acara berkapasitas tetap. Mesin TypeScript ini membandingkan keuntungan menjual tiket tambahan dengan risiko jumlah peserta yang datang melebihi kapasitas.

### Contoh acara dengan 100 kursi

Pada contoh ini, setiap pembeli punya peluang hadir 88%. Penyelenggara membatasi peluang kelebihan kapasitas hingga 5%. Apa yang terjadi jika peluang hadir naik menjadi 93%?

| Kebijakan | Harga | Kuota | Ekspektasi profit | Risiko pada 88% | Risiko pada 93% |
| --- | ---: | ---: | ---: | ---: | ---: |
| Batasi kuota pada kapasitas | 111 | 100 | 5.164,95 | 0% | 0% |
| Terapkan batas risiko pada 88% | 107 | 112 | 5.235,70 | 2,27% | 9,92% |
| Terapkan batas risiko pada kedua skenario | 108 | 107 | 5.220,70 | 0,25% | 4,73% |

Pada kuota 112, risiko mencapai 9,92% dalam skenario tekanan. Dengan menerapkan batas 5% pada kedua skenario, penyelenggara mengurangi kuota sebanyak lima tiket dan menaikkan harga satu satuan. Ekspektasi profit pada kondisi dasar turun 15,00 satuan.

Angka ini berasal dari [preset simulasi](src/data/presets.ts). Tingkat kehadiran 93% merupakan asumsi uji. Semua nilai uang memakai satuan moneter yang sama.

### Jalankan contoh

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

### Cara membaca hasil

- `evaluateScenario` menghitung satu keputusan. Jika risiko melampaui ambang, Anda tetap bisa memeriksa hasil dan penanda kelayakannya. Masukan yang tidak valid memicu `ModelError` dengan properti `code` dan `field`.
- `optimizeScenario` memeriksa seluruh pasangan harga dan kuota pada kisi. Mode `base` membatasi risiko dasar. Mode `stress` juga membatasi risiko pada `stressShowUpRate`. Keduanya memilih skor dasar tertinggi.
- `scoreJ` adalah ekspektasi profit dikurangi `riskAversion` kali varians profit. Gunakan `expectedProfit` untuk melihat nilai rata-rata profit dan `profitStdDev` untuk mengukur variasinya.
- `baseRisk` mengukur peluang setidaknya satu orang melebihi kapasitas. `expectedOverflow` mengukur rata-rata jumlah peserta yang melampaui kapasitas per acara.

### Batas model

Vertex memakai satu harga selama periode penjualan. Permintaan rata-rata sebelum pemotongan turun secara linear terhadap harga. Gunakan rentang harga yang sesuai dengan asumsi tersebut. Harga maksimum harus lebih rendah dari `demandIntercept / priceSensitivity` dan tepat berada pada kisi.

Mesin membulatkan permintaan ke bawah dan membatasi penjualan sesuai kuota. Semua tiket terjual menghasilkan pendapatan penuh. Setiap pembeli hadir secara independen dengan peluang yang sama. Jika pembeli sering datang atau batal bersama, risiko aktual dapat berbeda dari hasil simulasi.

Mesin menghitung probabilitas dari distribusi normal dan binomial secara langsung. Preset mencakup 17.061 pasangan. Batas implementasi saat ini sebesar 200.000 pasangan per optimasi dan 1.000 tiket per kuota.

### Verifikasi

| Perintah | Fungsi |
| --- | --- |
| `npm run typecheck` | Memeriksa tipe TypeScript tanpa menghasilkan berkas JavaScript |
| `npm test` | Menguji hasil acuan, stabilitas numerik, dan validasi masukan |
| `npm run benchmark` | Mengukur median dan persentil ke-95 waktu optimasi |

Lihat [AGENTS.md](AGENTS.md) untuk panduan perubahan mesin dan pengujian regresi.

[English](#english)
