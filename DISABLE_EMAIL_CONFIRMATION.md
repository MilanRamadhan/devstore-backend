# DISABLE EMAIL CONFIRMATION - SUPABASE

## ⚠️ PENTING: Agar user bisa langsung login tanpa konfirmasi email

### Langkah-langkah di Supabase Dashboard:

1. **Buka Supabase Dashboard**

   - Go to: https://supabase.com/dashboard/project/YOUR_PROJECT_ID

2. **Masuk ke Authentication Settings**

   - Klik "Authentication" di sidebar kiri
   - Klik "Settings" (atau "URL Configuration")

3. **Disable Email Confirmation**

   - Scroll ke bagian "Email Authentication"
   - **UNCHECK/MATIKAN** option: **"Enable email confirmations"**
   - Atau set: `Confirm email = OFF`

4. **Save Changes**
   - Klik tombol "Save" di bagian bawah

### Verifikasi:

Setelah diubah, user baru bisa langsung login tanpa perlu klik link konfirmasi di email.

### Testing:

```bash
# 1. Register user baru
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "password123",
    "displayName": "Test User"
  }'

# 2. Login LANGSUNG (tanpa konfirmasi email)
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "password123"
  }'
```

### Catatan:

- Email confirmation berguna untuk production
- Untuk development/testing, lebih praktis di-disable
- User tetap akan dapat welcome email (opsional)

## Alternative: Auto-confirm via Backend

Jika tidak bisa akses Supabase Dashboard, tambahkan ini di `authController.js`:

```javascript
// Di dalam register function, setelah signUp
if (data?.user?.id) {
  // Auto-confirm email via admin API
  await supabase.auth.admin.updateUserById(data.user.id, { email_confirm: true });
}
```

Tapi cara terbaik tetap via Dashboard Settings.
