# SIJARING PDAM — Aplikasi WebGIS Inventaris Jaringan Pipa & Aksesoris

Aplikasi web berbasis peta interaktif (**WebGIS Studio**) untuk mendata, menggambar, mengedit, dan merekap aset jaringan perpipaan distribusi/transmisi air bersih (**PDAM / PERUMDA Air Minum / SPAM**) beserta aksesorisnya (*Gate Valve, Air Valve, Wash Out, PRV, Tee, Bend, Reducer, Water Meter Induk DMA, Fire Hydrant, Reservoir, IPA*).

## Cara Menjalankan

1. **Cara Paling Mudah (Klik 2x di Windows):**
   Klik dua kali file `Jalankan-Aplikasi.bat` di dalam folder ini. Browser otomatis terbuka ke `http://localhost:3000`.
2. **Via Terminal / PowerShell:**
   ```powershell
   cd c:\Users\USER\Desktop\LSMA\gis-pipa-pdam
   npm start
   ```

## Toolset Gambar & Editing di Layar Utama

Seluruh alat penggambaran dan pengeditan selalu tampil di **Toolbar Utama** pada halaman Peta GIS (tanpa menutupi area peta):

### 1. Kelompok Alat Gambar
- **Pilih (`V` / `Esc`)** : Pilih objek dan geser peta normal.
- **Pipa Jalan (`P`)** : Cukup klik ujung awal & ujung akhir jalan — jalur pipa otomatis mengikuti lekukan jalan raya/gang + deteksi nama jalan otomatis!
- **Pipa Lurus (`L`)** : Tarik garis pipa lurus antar titik (misal crossing sungai / jembatan pipa).
- **Pipa GPS** : Rekam jalur otomatis dengan GPS sambil berjalan/berkendara di lapangan.
- **+ Aksesoris (`A`)** : Klik langsung di atas garis pipa untuk memasang cepat *Gate Valve, Tee, Elbow, Reducer, Air Valve, Wash Out, Dop, Meter DMA, atau Hydrant* (otomatis mengikuti diameter pipa!).

### 2. Kelompok Alat Editing Jaringan
- **Edit Titik (`E`)** : Klik pipa atau aksesoris mana saja di peta untuk menggeser titik belokan pipa, menambah titik belokan baru, menghapus titik belokan, atau menggeser posisi aksesoris.
- **Potong (`S`)** : Klik garis pipa mana saja di persimpangan untuk membelah pipa menjadi 2 ruas sekaligus menyisipkan *Tee / Gate Valve / Reducer* otomatis.
- **Gabung (`M`)** : Klik 2 ruas pipa yang bersambung untuk menyatukannya kembali menjadi 1 ruas pipa utuh.
- **Salin Spek** : Klik pipa yang sudah ada di peta untuk menyalin *Material, Diameter, & Zona DMA*-nya ke preset gambar aktif.
- **Edit Data** : Buka formulir edit atribut lengkap untuk aset yang sedang dipilih.

### 3. Kelompok Riwayat, Hapus, & Alat Bantu
- **Undo (`Ctrl + Z` / `Backspace`)** : Membatalkan titik gambar terakhir ATAU membatalkan aksi terakhir yang sudah tersimpan (tambah pipa, hapus objek, edit titik, potong, gabung).
- **Redo (`Ctrl + Y`)** : Mengulangi kembali aksi yang baru saja di-Undo.
- **Hapus (`Delete`)** : Jika ada objek terpilih, langsung menghapus objek tersebut dalam 1 klik. Jika belum ada objek terpilih, mengaktifkan **Mode Hapus Cepat (Eraser)** untuk menghapus objek di peta sekali klik (seluruhnya aman karena bisa di-**Undo**!).
- **Snap ON / OFF** : Menempelkan kursor otomatis ke ujung pipa / aksesoris terdekat.
- **Ukur** : Penggaris ukur jarak lapangan di atas peta.
