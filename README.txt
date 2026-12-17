CREDIT CALCULATOR PRO — v1.1

FILE UTAMA
- index.html, style.css, app.js
- manifest.json, sw.js
- logo.svg: logo di header aplikasi
- icons/icon-192.png dan icons/icon-512.png: ikon instalasi PWA
- README.txt

GANTI LOGO
1. Ganti logo.svg untuk logo yang terlihat di header aplikasi.
2. Ganti icons/icon-192.png dan icons/icon-512.png untuk ikon aplikasi saat diinstal.
3. Pertahankan nama dan lokasi file yang sama.
4. Commit perubahan di GitHub, lalu refresh aplikasi. Jika ikon lama masih terlihat, hapus aplikasi dari layar utama dan instal ulang setelah cache diperbarui.
Catatan: PNG ikon harus persegi 192x192 dan 512x512.

PUBLIKASI GITHUB PAGES
1. Buat repository baru bernama credit-calculator-pro.
2. Upload seluruh isi folder ini (bukan folder pembungkusnya) ke root repository.
3. Pastikan index.html berada di root.
4. Repository Settings > Pages.
5. Build and deployment: Deploy from a branch.
6. Branch: main; Folder: /(root); Save.
7. Setelah GitHub Pages menerbitkan URL HTTPS, buka URL itu di Chrome.
8. Android: menu Chrome > Install app / Add to Home screen.
   Desktop Chrome/Edge: ikon Install di address bar atau menu browser.

FORMAT ANGKA RUPIAH
Input nominal rupiah kini otomatis memakai pemisah ribuan titik saat keluar dari kolom.
Contoh: 450000000 menjadi 450.000.000. Semua hasil nominal ditampilkan dalam format Rupiah Indonesia.

FITUR
Flat, Anuitas, Efektif; Grace Period (bunga dibayar, bunga ditangguhkan tanpa kapitalisasi, atau bunga dikapitalisasi); Balloon Payment berdasarkan nominal atau persentase plafon; bunga tahunan/bulanan; basis bulanan, Actual/360, Actual/365;
jadwal, perbandingan, pelunasan sebagian/penuh, riwayat lokal, CSV untuk Excel,
cetak PDF, PWA.

PENTING
Paket ini adalah prototipe fungsional awal, belum tervalidasi untuk kontrak kredit bank.
Sebelum dipakai operasional, uji hasil dengan contoh jadwal resmi bank, termasuk
aturan hari, tanggal jatuh tempo, pembulatan, angsuran terakhir dan pelunasan.
Ekspor Excel saat ini CSV; PDF melalui dialog cetak browser. Data riwayat tersimpan
di browser/perangkat, tidak tersinkron antarperangkat.

CATATAN FITUR GP & BALLOON (VERSI PEMBARUAN)
- Tenor yang diinput adalah tenor angsuran setelah masa GP dan/atau periode Balloon. Masa GP dan Balloon ditambahkan di depan tenor anuitas.
- Mode GP: bunga dibayar selama pokok ditunda; bunga ditunda dan ditagihkan pada angsuran reguler pertama; atau bunga dikapitalisasi ke saldo.
- Balloon Payment adalah periode angsuran ringan dengan pembayaran bulanan yang ditentukan pengguna. Pembayaran mengurangi bunga berjalan terlebih dahulu. Kekurangan bunga dicatat sebagai bunga tertunda dan ditagihkan satu kali pada angsuran anuitas pertama setelah Balloon; kelebihan pembayaran mengurangi pokok.
- Fitur sisa pokok akhir (opsional) tetap tersedia secara terpisah, dengan nominal atau persentase plafon awal, dan dilunasi pada jatuh tempo terakhir.
- Jika GP dan Balloon dipakai bersamaan, urutannya: GP, periode Balloon, lalu tenor angsuran reguler. Bunga tertunda dari fase-fase tersebut dijumlahkan dan ditagihkan satu kali pada angsuran reguler pertama.
- Pada basis bulanan, bunga tahunan dibagi 12. Basis Actual/360 dan Actual/365 tetap memakai perhitungan harian.
- Ini model simulasi generik. Validasi terhadap perjanjian, metode bank, pajak/biaya, aturan tanggal dan pembulatan wajib dilakukan sebelum penggunaan operasional.
