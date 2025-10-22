# 🔧 FIX: User Baru Tidak Muncul di Database

## 🎯 ROOT CAUSE yang Ditemukan:

Profile **TIDAK** otomatis dibuat saat user register!

### Masalah:

- User ter-register di **Supabase Auth** (auth.users)
- Tapi **TIDAK** ada record di table **profiles**
- Akibatnya:
  - User tidak muncul di Admin Dashboard
  - User tidak bisa apply seller (foreign key constraint)
  - User tidak kelihatan di list users

## ✅ SOLUSI LENGKAP:

---

### **Solusi 1: Buat Trigger di Supabase (RECOMMENDED)** ⭐

Trigger akan otomatis membuat profile setiap kali ada user baru register.

1. **Buka Supabase Dashboard**
2. Klik **SQL Editor**
3. Klik **New Query**
4. **Copy-paste SQL ini:**

```sql
-- CREATE TRIGGER FOR AUTO-CREATE PROFILE
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, role, created_at, updated_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.email),
    'buyer',
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
```

5. **Klik "Run"**
6. ✅ **DONE!** Sekarang setiap user baru akan otomatis punya profile

---

### **Solusi 2: Fix Manual untuk User yang Sudah Register**

Jika ada user yang sudah register tapi belum punya profile:

```sql
-- List users in auth.users yang belum punya profile
SELECT
  u.id,
  u.email,
  u.created_at,
  p.id as profile_id
FROM auth.users u
LEFT JOIN public.profiles p ON u.id = p.id
WHERE p.id IS NULL;

-- Create profile untuk user yang missing
INSERT INTO public.profiles (id, email, display_name, role, created_at, updated_at)
SELECT
  u.id,
  u.email,
  COALESCE(u.raw_user_meta_data->>'display_name', u.email),
  'buyer',
  u.created_at,
  NOW()
FROM auth.users u
LEFT JOIN public.profiles p ON u.id = p.id
WHERE p.id IS NULL;
```

---

### **Solusi 3: Backend Controller Sudah Diperbaiki**

Backend controller sudah saya perbaiki untuk memastikan profile selalu dibuat saat register. File: `src/controllers/authController.js`

Perubahan:

- ✅ Insert profile dengan semua field required
- ✅ Better error handling
- ✅ Log lebih detail
- ✅ Fallback jika trigger belum ada

---

## 🧪 Testing Setelah Fix:

### Test 1: Register User Baru

1. Buka `http://localhost:3000/register`
2. Isi form registrasi
3. Submit
4. **Check di Supabase:**
   - Table `auth.users` → user baru ada ✅
   - Table `profiles` → profile baru ada ✅

### Test 2: Cek di Admin Dashboard

1. Login sebagai admin
2. Pergi ke tab **"Users"**
3. **User baru harus muncul** di list ✅

### Test 3: Apply Seller

1. Login sebagai user baru
2. Pergi ke `/profile`
3. Klik "Jadi Seller"
4. **Harus bisa submit tanpa error** ✅

---

## 🔍 Verifikasi Trigger Sudah Jalan:

```sql
-- Check trigger exists
SELECT trigger_name, event_manipulation, event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'on_auth_user_created';

-- Should return 1 row:
-- trigger_name: on_auth_user_created
-- event_manipulation: INSERT
-- event_object_table: users
```

---

## 📊 Monitoring:

Cek apakah semua user sudah punya profile:

```sql
-- Count users vs profiles
SELECT
  (SELECT COUNT(*) FROM auth.users) as total_users,
  (SELECT COUNT(*) FROM public.profiles) as total_profiles,
  (SELECT COUNT(*) FROM auth.users u LEFT JOIN public.profiles p ON u.id = p.id WHERE p.id IS NULL) as missing_profiles;

-- Expected: missing_profiles = 0
```

---

## 🎯 KESIMPULAN:

1. **Masalah:** Tidak ada trigger untuk auto-create profile
2. **Solusi:** Buat trigger + perbaiki backend controller
3. **Hasil:** User baru otomatis punya profile
4. **Status:** Backend controller sudah diperbaiki ✅
5. **Action Required:** **Jalankan SQL trigger di Supabase** ⚠️

---

## 📝 File Terkait:

- Migration: `migrations/create_profile_trigger.sql`
- Controller: `src/controllers/authController.js` (sudah diperbaiki)
- Test script: `scripts/testRegistration.js`

Setelah menjalankan SQL trigger, coba register user baru dan pastikan muncul di admin dashboard! 🚀
