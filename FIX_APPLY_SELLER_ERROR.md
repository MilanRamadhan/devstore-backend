# 🔧 FIX: Error 500 saat Apply Seller

## Masalah

Error 500 terjadi karena tabel `seller_applications` tidak memiliki kolom `updated_at`, tetapi ada trigger yang mencoba mengupdate kolom tersebut.

## Solusi Cepat

### Cara 1: Via Supabase SQL Editor (RECOMMENDED)

1. **Buka Supabase Dashboard** → Pilih project Anda
2. **Klik "SQL Editor"** di sidebar kiri
3. **Klik "New Query"**
4. **Copy-paste SQL berikut:**

```sql
-- Add updated_at column if not exists
ALTER TABLE seller_applications
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Update existing rows
UPDATE seller_applications
SET updated_at = created_at
WHERE updated_at IS NULL;

-- Create or replace trigger function
CREATE OR REPLACE FUNCTION update_seller_applications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop and recreate trigger
DROP TRIGGER IF EXISTS update_seller_applications_updated_at_trigger ON seller_applications;

CREATE TRIGGER update_seller_applications_updated_at_trigger
  BEFORE UPDATE ON seller_applications
  FOR EACH ROW
  EXECUTE FUNCTION update_seller_applications_updated_at();

-- Verify column exists
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'seller_applications'
AND column_name = 'updated_at';
```

5. **Klik "Run"** atau tekan `Ctrl+Enter`
6. **Verify:** Harus muncul 1 row dengan:
   - column_name: `updated_at`
   - data_type: `timestamp with time zone`

### Cara 2: Drop Trigger Sementara (Quick Fix)

Jika Cara 1 tidak bisa, drop trigger dulu:

```sql
-- Drop trigger temporarily
DROP TRIGGER IF EXISTS update_seller_applications_updated_at_trigger ON seller_applications;

-- Verify trigger dropped
SELECT trigger_name
FROM information_schema.triggers
WHERE event_object_table = 'seller_applications';
```

Setelah ini, apply seller seharusnya bisa jalan (tapi tidak ada auto-update timestamp).

## Testing

Setelah menjalankan SQL:

1. Refresh halaman profile
2. Klik "Jadi Seller"
3. Isi form aplikasi seller
4. Submit → Seharusnya berhasil tanpa error 500

## Verifikasi di Database

Cek apakah aplikasi tersimpan:

```sql
SELECT id, user_id, store_name, status, created_at, updated_at
FROM seller_applications
ORDER BY created_at DESC
LIMIT 5;
```

Seharusnya muncul record baru dengan status "pending".

---

## Root Cause

Tabel `seller_applications` dibuat tanpa kolom `updated_at`, tetapi ada trigger yang mencoba set kolom tersebut saat UPDATE. Ini menyebabkan error PostgreSQL:

```
Error: column "updated_at" does not exist
```

Migration file sudah ada di `migrations/add_updated_at_to_seller_applications.sql` tapi tidak ter-apply otomatis karena tidak ada migration runner di project ini.
