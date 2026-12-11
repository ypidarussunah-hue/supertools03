SUPERTOOLS03 / TOOLSBARU1 — PASSWORD GATE

ISI PAKET
- index.html: salinan persis file yang diberikan; tidak diubah.
- LP3H-Export-Matriks-Bahan-Produk.user.js: file tambahan dari ZIP asli, opsional dan tidak digunakan oleh gate.
- netlify.toml: meneruskan semua rute melalui Edge Function gate.
- netlify/edge-functions/gate.ts: halaman login dan pemeriksaan sesi.

LANGKAH DEPLOY
1. Di Netlify buka site yang terhubung ke repository supertools03/toolsbaru1.
2. Project configuration > Environment variables.
3. Pastikan P3H_PASSCODE dan P3H_COOKIE_SECRET sudah ada. Nama harus persis sama.
4. P3H_COOKIE_SECRET harus acak dan minimal 32 karakter. Jangan samakan dengan password.
5. Scope harus mencakup Edge Functions dan context Production (pilih All scopes / All deploy contexts jika tersedia).
6. Pastikan root deploy berisi index.html, netlify.toml, dan folder netlify/edge-functions/gate.ts.
7. Jika memakai GitHub, unggah semua file/folder ini ke root branch yang menjadi Production branch. Repository boleh tetap berisi file lain.
8. Netlify > Deploys > Trigger deploy > Deploy site. Tunggu Published.

UJI WAJIB
- Buka URL site dalam Incognito: harus tampil halaman login.
- Password salah: tetap ditolak.
- Password benar: Workspace terbuka.
- Refresh: sesi tetap berlaku (12 jam).
- Buka /__auth/logout: sesi dihapus dan kembali ke login.
- Buka URL utama lagi: login diminta.

CATATAN
- Kode membaca P3H_PASSCODE dan P3H_COOKIE_SECRET, sesuai nama variabel pada screenshot pengguna.
- Password dan secret tidak ditulis ke HTML atau GitHub.
- Gate memakai cookie HttpOnly, Secure, SameSite=Lax dengan token HMAC-SHA256.
- File index.html disalin apa adanya. File userscript dipertahankan sebagai file opsional; bukan bagian sistem password.
- Belum ada akses ke dashboard Netlify atau deployment live, jadi keberhasilan produksi hanya dapat dipastikan setelah tes Incognito di atas.

PERBAIKAN 2026-12-11 — SERVER API HANYA ADMIN + TOKEN DI SERVER
- Menu Server API dan Export Master hanya muncul pada mode Admin.
  P3H login dengan P3H_PASSCODE; Admin login dengan P3H_ADMIN_PASSCODE
  (atau tombol Admin di Workspace setelah login P3H).
- URL Apps Script dan token tidak lagi ada di index.html/browser.
  Tambahkan Environment Variables Netlify (scope Edge Functions, Production):
  1. P3H_ADMIN_PASSCODE  = kata sandi Admin (beda dari kata sandi P3H)
  2. GAS_WEB_APP_URL     = URL deployment Apps Script berakhiran /exec
  3. GAS_SHARED_SECRET   = token BARU (rotasi; token lama pernah tampil
     di halaman dan repo publik, anggap bocor)
- Di Code.gs Google Sheets: ganti SHARED_SECRET dengan token baru yang sama
  persis dengan GAS_SHARED_SECRET, lalu Deploy versi baru.
- Deploy ulang Netlify. Uji: login P3H -> tidak ada menu Server API,
  sinkronisasi dan usulan tetap jalan; tombol Admin + kata sandi Admin ->
  menu Server API muncul; Keluar Mode Admin -> menu hilang lagi.
- Perbaikan lain: gerbang Periksa Bukti sebelum unduh Excel bahan,
  Unduh/Pulihkan Cadangan Draf (JSON, simpan pribadi), template impor CSV,
  peringatan PPH wawancara PU, koreksi ejaan KHUSUS/DISEBARKAN,
  label tombol header dan bar bawah HP lebih ringkas.
