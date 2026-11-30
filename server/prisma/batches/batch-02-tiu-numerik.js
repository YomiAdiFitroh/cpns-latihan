import { mc } from "../helpers.js";

export default [
  // ---------- Berhitung (+5) ----------
  mc("TIU", "Berhitung", "Hasil dari 0,75 x 48 + 1/4 x 32 adalah...",
    ["40", "42", "44", "46"], 2, "0,75 x 48 = 36 dan 1/4 x 32 = 8, jumlahnya 44."),
  mc("TIU", "Berhitung", "Nilai dari (2^5 x 2^3) : 2^6 adalah...",
    ["2", "4", "8", "16"], 1, "2^5 x 2^3 = 2^8. Lalu 2^8 : 2^6 = 2^2 = 4."),
  mc("TIU", "Berhitung", "Hasil dari 12,5% x 640 - 15% x 200 adalah...",
    ["40", "45", "50", "55"], 2, "12,5% x 640 = 80 dan 15% x 200 = 30, selisihnya 50."),
  mc("TIU", "Berhitung", "Hasil dari akar 144 + akar 81 - akar 49 adalah...",
    ["12", "14", "16", "18"], 1, "12 + 9 - 7 = 14."),
  mc("TIU", "Berhitung", "Hasil dari 3/5 : 3/10 + 1/2 adalah...",
    ["5/2", "3", "2", "7/2"], 0, "3/5 : 3/10 = 3/5 x 10/3 = 2, lalu 2 + 1/2 = 5/2."),

  // ---------- Deret angka (+5) ----------
  mc("TIU", "Deret angka", "Tentukan angka selanjutnya: 7, 10, 16, 28, 52, ...",
    ["88", "96", "100", "104"], 2, "Polanya dikali 2 lalu dikurangi 4: 52 x 2 - 4 = 100."),
  mc("TIU", "Deret angka", "Tentukan angka selanjutnya: 3, 5, 9, 17, 33, ...",
    ["57", "63", "65", "67"], 2, "Polanya dikali 2 lalu dikurangi 1: 33 x 2 - 1 = 65."),
  mc("TIU", "Deret angka", "Tentukan angka selanjutnya: 2, 5, 10, 17, 26, ...",
    ["35", "36", "37", "38"], 2, "Polanya n kuadrat ditambah 1: 6 kuadrat + 1 = 37."),
  mc("TIU", "Deret angka", "Tentukan angka selanjutnya: 5, 2, 8, 4, 11, 8, 14, ...",
    ["12", "14", "16", "18"], 2, "Suku ganjil naik +3 (5, 8, 11, 14), suku genap dikali 2 (2, 4, 8, 16)."),
  mc("TIU", "Deret angka", "Tentukan angka selanjutnya: 2, 3, 5, 8, 13, ...",
    ["19", "20", "21", "22"], 2, "Setiap suku adalah jumlah dua suku sebelumnya: 8 + 13 = 21."),

  // ---------- Perbandingan kuantitatif (+4) ----------
  mc("TIU", "Perbandingan kuantitatif", "Kehadiran pegawai: Unit A hadir 45 dari 50 orang, Unit B hadir 36 dari 40 orang, Unit C hadir 27 dari 30 orang. Pernyataan yang benar adalah...",
    ["Ketiga unit memiliki persentase kehadiran yang sama", "Unit A paling tinggi persentase kehadirannya", "Unit C paling rendah persentase kehadirannya", "Persentase kehadiran Unit B lebih tinggi daripada Unit A"], 0,
    "Ketiganya 90%: 45/50, 36/40, dan 27/30. Bandingkan persentasenya, jangan jumlah orangnya."),
  mc("TIU", "Perbandingan kuantitatif", "Kendaraan P menempuh 150 km dalam 2,5 jam. Kendaraan Q menempuh 220 km dalam 3,5 jam. Pernyataan yang benar adalah...",
    ["Kecepatan rata-rata P sama dengan Q", "Kecepatan rata-rata Q lebih besar daripada P", "Kecepatan rata-rata P lebih besar daripada Q", "Kecepatan keduanya tidak dapat dibandingkan"], 1,
    "P = 60 km/jam, Q = 220 / 3,5 = sekitar 62,9 km/jam, jadi Q sedikit lebih cepat."),
  mc("TIU", "Perbandingan kuantitatif", "Diketahui x = 3/7 dan y = 0,43. Hubungan x dan y yang benar adalah...",
    ["x > y", "x < y", "x = y", "Hubungan tidak dapat ditentukan"], 1,
    "3/7 = 0,4285..., sedikit lebih kecil dari 0,43, jadi x < y."),
  mc("TIU", "Perbandingan kuantitatif", "Harga sebuah barang naik 20%, kemudian turun 20% dari harga baru. Dibandingkan harga awal, harga akhirnya...",
    ["Sama dengan harga awal", "4% lebih rendah", "4% lebih tinggi", "2% lebih rendah"], 1,
    "1,2 x 0,8 = 0,96, jadi harga akhir 96% dari harga awal, atau 4% lebih rendah."),

  // ---------- Soal cerita (+6) ----------
  mc("TIU", "Soal cerita", "Sebuah pabrik memproduksi 240 unit dalam 6 hari. Dengan laju yang sama, produksi dalam 20 hari adalah...",
    ["600 unit", "700 unit", "800 unit", "900 unit"], 2, "240 / 6 = 40 unit per hari, jadi 40 x 20 = 800 unit."),
  mc("TIU", "Soal cerita", "Selisih umur kakak dan adik adalah 6 tahun. Lima tahun lagi jumlah umur mereka 40 tahun. Umur kakak sekarang adalah...",
    ["16 tahun", "18 tahun", "20 tahun", "22 tahun"], 1,
    "Kakak = k, adik = k - 6. (k + 5) + (k - 6 + 5) = 40, jadi 2k + 4 = 40 dan k = 18."),
  mc("TIU", "Soal cerita", "Seorang pedagang membeli 40 mangga seharga Rp800.000. Lima mangga busuk, sisanya dijual Rp30.000 per buah. Keuntungannya adalah...",
    ["Rp200.000", "Rp250.000", "Rp300.000", "Rp350.000"], 1,
    "Penjualan 35 x 30.000 = 1.050.000. Keuntungan = 1.050.000 - 800.000 = 250.000."),
  mc("TIU", "Soal cerita", "Sebuah kolam diisi pipa A hingga penuh dalam 4 jam, dan pipa B dalam 12 jam. Jika kedua pipa dibuka bersamaan, kolam penuh dalam...",
    ["2 jam", "3 jam", "4 jam", "8 jam"], 1, "1/4 + 1/12 = 4/12 = 1/3 per jam, jadi 3 jam."),
  mc("TIU", "Soal cerita", "Jarak dua kota pada peta 6 cm dengan skala 1 : 2.500.000. Jarak sebenarnya adalah...",
    ["100 km", "120 km", "150 km", "200 km"], 2,
    "6 x 2.500.000 = 15.000.000 cm = 150 km."),
  mc("TIU", "Soal cerita", "Perbandingan siswa laki-laki dan perempuan di suatu kelas adalah 3 : 2. Jika ditambah 6 siswa perempuan, perbandingannya menjadi 1 : 1. Jumlah siswa semula adalah...",
    ["24", "30", "36", "42"], 1,
    "Laki-laki 3x, perempuan 2x. Setelah ditambah 6, 3x = 2x + 6, jadi x = 6 dan total semula 5x = 30."),
];