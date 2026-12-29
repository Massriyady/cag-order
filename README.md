# CAG Order

Web e-order CV Creative Amdar Group. Satu kali isi order menghasilkan lima dokumen:
Quotation, Invoice, Delivery Order, Berita Acara Serah Terima (BAST), dan Kuitansi.
Semuanya bisa dicetak ke PDF atau diunduh sebagai Excel.

## Mulai memakai

1. Buka `index.html` di Chrome atau Edge.
2. Buka **Pengaturan → Data & backup → Pulihkan dari backup**, pilih `data-awal-cag.json`,
   lalu pilih **Gabungkan**. Profil perusahaan dan order 006 langsung terisi.
3. Periksa **Pengaturan → Penomoran dokumen**. Nomor awal disetel **8** karena 006 dan 007 sudah terpakai.
4. Klik **Order Baru**.

Tanpa Firebase, data hanya tersimpan di browser komputer yang dipakai. Unduh backup secara berkala.
Data di alamat yang berbeda (file di komputer dan situs GitHub) juga terpisah; pindahkan lewat backup.

## Harga dan pajak

- Isi **Harga satuan** (sebelum pajak) atau **Termasuk PPN** (harga toko). Yang satu mengisi yang lain.
- PPN = 12% × DPP nilai lain (11/12 × harga setelah diskon), jadi efektif 11%.
- **Paskan total** menggeser harga satu barang sedikit agar total akhir tepat sama dengan jumlah harga toko.
- Tempat meterai muncul di Invoice dan Kuitansi bila total di atas Rp5.000.000.

## Memasang di GitHub Pages

1. Buat repositori baru, misalnya `cag-order`.
2. Unggah **isi folder ini** ke repositori tersebut.
3. Buka **Settings → Pages**, pilih branch `main` dan folder `/ (root)`.
4. Situs terbuka di `https://<nama-akun>.github.io/cag-order/`.

> **Jangan unggah `data-awal-cag.json` atau file backup.** Isinya nomor rekening, kontak, dan data order,
> sedangkan repositori GitHub Pages gratis bisa dilihat semua orang.

## Login admin dan data bersama (opsional)

Diperlukan bila order harus bisa dibuka dari beberapa komputer. Pakai proyek Firebase **khusus CAG**,
jangan proyek NAF Order: kedua aplikasi memakai nama koleksi yang sama sehingga datanya akan tercampur.

1. Di Firebase Console, buat proyek baru dan tambahkan aplikasi web.
2. **Authentication**: aktifkan *Email/Password*, lalu tambahkan akun Anda. Catat UID-nya.
3. **Firestore Database**: buat database, lalu pasang aturan ini di tab *Rules*:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       function isAdmin() {
         return request.auth != null
           && exists(/databases/$(database)/documents/admins/$(request.auth.uid));
       }
       match /admins/{uid} {
         allow get: if request.auth != null && request.auth.uid == uid;
         allow read, write: if isAdmin();
       }
       match /orders/{id} { allow read, write: if isAdmin(); }
       match /app/{id}    { allow read, write: if isAdmin(); }
     }
   }
   ```

4. Buat koleksi `admins` dengan satu dokumen: ID dokumen = UID Anda, isi `role` = `admin`.
5. **Authentication → Settings → Authorized domains**: tambahkan `<nama-akun>.github.io`.
6. Ganti seluruh isi `firebase-config.txt` dengan kode konfigurasi web dari Firebase, lalu unggah.
7. Buka situs, login, dan pulihkan backup agar data masuk ke server.

## Mengubah file aplikasi

Naikkan `VERSION` di `sw.js` dan `APP_VERSION` di `config.js` setiap kali mengunggah perubahan,
supaya salinan offline yang lama dibersihkan.
