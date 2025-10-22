# 🚀 INSTRUKSI MIGRATION DATABASE

## ⚠️ PENTING: Migration Harus Dijalankan Dulu!

Error yang Anda alami (`Could not find the 'asset_path' column`) terjadi karena **database schema belum di-update**.

---

## 📋 Cara Menjalankan Migration

### **Opsi 1: Via Supabase Dashboard (PALING MUDAH) ✅**

1. **Buka Supabase Dashboard**

   - Login ke https://supabase.com/dashboard
   - Pilih project DevStore Anda

2. **Buka SQL Editor**

   - Klik menu **"SQL Editor"** di sidebar kiri
   - Klik tombol **"+ New query"**

3. **Copy SQL Migration**

   - Buka file: `devstore-backend/migrations/dual_delivery_mode.sql`
   - Select All (Ctrl+A) dan Copy (Ctrl+C)
   - Paste ke SQL Editor

4. **Jalankan Migration**

   - Klik tombol **"Run"** atau tekan **Ctrl+Enter**
   - Tunggu sampai selesai (sekitar 5-10 detik)
   - Pastikan ada pesan sukses di bagian bawah

5. **Verifikasi**
   - Klik menu **"Table Editor"** di sidebar
   - Cek apakah tabel `order_items` dan `deliverables` sudah muncul
   - Buka tabel `products` dan cek apakah ada kolom baru:
     - `delivery` (instant/custom)
     - `asset_path`
     - `license`
     - `requires_brief`
     - `custom_eta_days`

---

### **Opsi 2: Via psql (Jika Anda familiar dengan command line)**

```bash
# Download connection string dari Supabase Dashboard
# Settings > Database > Connection string > Transaction mode

psql "postgresql://postgres.[YOUR_REF]:[PASSWORD]@db.[YOUR_REF].supabase.co:5432/postgres" \
  -f migrations/dual_delivery_mode.sql
```

---

## ✅ Setelah Migration Berhasil

1. **Restart Backend Server**

   ```bash
   cd devstore-backend
   npm run dev
   ```

2. **Test Create Product**

   - Login sebagai seller
   - Buka `/seller/products/new`
   - Create produk (instant atau custom)
   - Error 500 seharusnya sudah hilang ✅

3. **Test Checkout**
   - Login sebagai buyer
   - Add produk ke cart
   - Checkout
   - Error internal seharusnya sudah hilang ✅

---

## 📊 Yang Akan Dibuat oleh Migration

### **New Tables:**

- ✅ `order_items` - Detail produk dalam order (support instant & custom)
- ✅ `deliverables` - File hasil custom order yang diupload seller

### **New Columns in `products`:**

- ✅ `delivery` - Mode delivery (instant/custom)
- ✅ `asset_path` - Path file ZIP untuk instant products
- ✅ `license` - License type (MIT, GPL, Commercial, etc)
- ✅ `requires_brief` - Custom: butuh brief dari buyer?
- ✅ `custom_eta_days` - Custom: estimasi hari pengerjaan

### **New Columns in `orders`:**

- ✅ `status` - Order status enum (PENDING_PAYMENT, PAID, IN_PROGRESS, etc)
- ✅ `gross_amount` - Total pembayaran
- ✅ `midtrans_order_id` - ID dari Midtrans
- ✅ `snap_token` - Token untuk Midtrans Snap

### **New ENUMs:**

- ✅ `delivery_type` - (instant, custom)
- ✅ `order_status` - (PENDING_PAYMENT, PAID, REQUIRES_BRIEF, IN_PROGRESS, DELIVERED, COMPLETED, CANCELLED, REFUNDED)

---

## 🔍 Troubleshooting

### Error: "relation order_items does not exist"

→ Migration belum dijalankan. Ikuti Opsi 1 di atas.

### Error: "column asset_path does not exist"

→ Migration belum selesai. Jalankan ulang migration SQL.

### Error: "type delivery_type does not exist"

→ ENUM belum dibuat. Jalankan seluruh migration file (jangan sebagian).

---

## 📞 Need Help?

Jika ada error saat menjalankan migration:

1. Screenshot error message
2. Cek Supabase logs: Dashboard > Logs
3. Pastikan tidak ada typo saat copy-paste SQL

---

**Setelah migration berhasil, semua error seharusnya hilang!** ✅
