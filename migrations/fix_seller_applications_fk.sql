-- Fix seller_applications table references
-- Problem: reviewed_by references auth.users but should reference profiles

-- Step 1: Drop existing foreign key constraint if exists
ALTER TABLE seller_applications 
DROP CONSTRAINT IF EXISTS seller_applications_reviewed_by_fkey;

-- Step 2: Add correct foreign key to profiles instead of auth.users
ALTER TABLE seller_applications
ADD CONSTRAINT seller_applications_reviewed_by_fkey 
FOREIGN KEY (reviewed_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- Step 3: Verify the fix
SELECT 
  tc.constraint_name, 
  tc.table_name, 
  kcu.column_name, 
  ccu.table_name AS foreign_table_name,
  ccu.column_name AS foreign_column_name 
FROM information_schema.table_constraints AS tc 
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_name = tc.constraint_name
  AND ccu.table_schema = tc.table_schema
WHERE tc.table_name = 'seller_applications' 
  AND tc.constraint_type = 'FOREIGN KEY';
