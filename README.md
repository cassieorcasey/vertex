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

Run these commands from the repository root with Node.js 24 and npm. The reference run used Node.js 24.11.0 and npm 11.6.1.

```sh
npm ci
npm run typecheck
npm test
npm run --silent reproduce
```

The last command prints one JSON report to standard output. It includes the model version, units, inputs, grid size and unrounded results for `withoutOverbooking`, `base` and `stress`. Each search evaluates 141 prices and 121 quotas. Direct distribution calculations use no random samples. Compare decisions exactly and round reported profits and percentages to two decimal places for the table above.

To evaluate a single decision or change the assumptions, start `node` in the repository root and paste this example.

```js
const { STRESS_EXAMPLE } = await import("./src/data/presets.ts");
const { evaluateScenario, optimizeScenario } = await import("./src/model/index.ts");

const input = { ...STRESS_EXAMPLE, maxOverflowProbability: 0.05 };
const manual = evaluateScenario(input, { price: 107, quota: 112 });
const base = optimizeScenario(input, "base");
const stress = optimizeScenario(input, "stress");

console.table([base.withoutOverbooking, base.best, stress.best]);
console.log(manual.baseFeasible, manual.stressFeasible); // true false
```

To try a different event, edit the parameters in `input`. Enter rates as proportions. For example, use `0.05` for a 5% risk limit. See the [input and result types](src/model/types.ts) for the full list of fields.

### Where the code lives

| Path | Responsibility |
| --- | --- |
| [Model API](src/model/index.ts) | Evaluate a decision or search the grid. The engine accepts typed inputs and returns numeric results. |
| [Presets](src/data/presets.ts) | Define the reference inputs, unit conventions and version. |
| [Comparison pipeline](src/pipeline/compare.ts) | Call `comparePolicies(input)` with a stress rate to compare all three policies and capture their assumptions. |
| [Command line](src/cli/reproduce.ts) | Select the example and write JSON. Chart consumers can import the model or comparison function directly. |

Keep currency formatting, rounding and chart coordinates in the consuming application. The [architecture test](tests/architecture.test.ts) compiles the model in isolation against ES2022.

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

Jalankan perintah berikut dari direktori utama repo dengan Node.js 24 dan npm. Pengujian acuan memakai Node.js 24.11.0 dan npm 11.6.1.

```sh
npm ci
npm run typecheck
npm test
npm run --silent reproduce
```

Perintah terakhir mencetak satu laporan JSON ke keluaran standar. Laporan memuat versi model, satuan, input, ukuran kisi, serta hasil presisi penuh untuk `withoutOverbooking`, `base` dan `stress`. Setiap pencarian mengevaluasi 141 harga dan 121 kuota. Mesin menghitung distribusi secara langsung tanpa sampel acak. Cocokkan harga dan kuota secara persis. Untuk membandingkan dengan tabel di atas, bulatkan profit dan persentase risiko ke dua angka desimal.

Untuk mengevaluasi satu keputusan atau mengubah asumsi, buka `node` dari direktori utama repo dan tempel contoh ini.

```js
const { STRESS_EXAMPLE } = await import("./src/data/presets.ts");
const { evaluateScenario, optimizeScenario } = await import("./src/model/index.ts");

const input = { ...STRESS_EXAMPLE, maxOverflowProbability: 0.05 };
const manual = evaluateScenario(input, { price: 107, quota: 112 });
const base = optimizeScenario(input, "base");
const stress = optimizeScenario(input, "stress");

console.table([base.withoutOverbooking, base.best, stress.best]);
console.log(manual.baseFeasible, manual.stressFeasible); // true false
```

Untuk mencoba acara lain, ubah parameter pada `input`. Masukkan persentase sebagai proporsi. Misalnya, gunakan `0.05` untuk batas risiko 5%. Lihat [tipe masukan dan hasil](src/model/types.ts) untuk daftar lengkap.

### Struktur kode

| Lokasi | Tanggung jawab |
| --- | --- |
| [API model](src/model/index.ts) | Mengevaluasi satu keputusan atau mencari pasangan optimal. Mesin menerima parameter bertipe dan mengembalikan hasil numerik. |
| [Preset](src/data/presets.ts) | Mendefinisikan input acuan, satuan dan versi model. |
| [Perbandingan kebijakan](src/pipeline/compare.ts) | Panggil `comparePolicies(input)` dengan tingkat kehadiran skenario tekanan untuk membandingkan tiga kebijakan sekaligus mencatat asumsi. |
| [Baris perintah](src/cli/reproduce.ts) | Memilih contoh dan menulis JSON. Aplikasi grafik dapat mengimpor model atau fungsi perbandingan secara langsung. |

Lakukan pemformatan mata uang, pembulatan dan pemetaan koordinat grafik di aplikasi pengguna model. [Uji arsitektur](tests/architecture.test.ts) memeriksa kompilasi model secara terisolasi dengan pustaka standar ES2022.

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
