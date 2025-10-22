-- Migration: Create Admin User
-- Email: admin@gmail.com
-- Password: adminadmin
-- IMPORTANT: Run this in Supabase SQL Editor

-- Step 1: Create user in auth.users (Supabase Auth)
-- Password hash for "adminadmin" - you need to use Supabase Dashboard to create this user first
-- Go to: Authentication > Users > Add User
-- Email: admin@gmail.com
-- Password: adminadmin
-- Then copy the user ID and use it below

-- Step 2: After creating user in Auth, update their profile
-- Replace 'USER_ID_FROM_AUTH' with actual UUID from auth.users

-- If you already created the user via Supabase Dashboard, just run this:
INSERT INTO profiles (id, email, display_name, role, created_at, updated_at)
VALUES (
  (SELECT id FROM auth.users WHERE email = 'admin@gmail.com'),
  'admin@gmail.com',
  'Administrator',
  'admin',
  NOW(),
  NOW()
)
ON CONFLICT (id) DO UPDATE
SET role = 'admin',
    display_name = 'Administrator';

-- Verify admin user
SELECT id, email, display_name, role FROM profiles WHERE email = 'admin@gmail.com';

-- ALTERNATIVE: If you want to create manually
-- Just insert with a UUID:
/*
INSERT INTO profiles (id, email, display_name, role, created_at, updated_at)
VALUES (
  'a0000000-0000-0000-0000-000000000001', -- Custom UUID for admin
  'admin@gmail.com',
  'Administrator',
  'admin',
  NOW(),
  NOW()
);
*/
