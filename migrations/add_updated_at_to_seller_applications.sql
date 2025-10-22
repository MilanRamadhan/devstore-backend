-- Add missing updated_at column and fix trigger
-- Problem: Table seller_applications missing updated_at column but has trigger for it

-- Step 1: Check if column exists
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'seller_applications' 
        AND column_name = 'updated_at'
    ) THEN
        -- Add updated_at column if it doesn't exist
        ALTER TABLE seller_applications 
        ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
        
        RAISE NOTICE 'Column updated_at added to seller_applications';
    ELSE
        RAISE NOTICE 'Column updated_at already exists';
    END IF;
END $$;

-- Step 2: Update existing rows to have updated_at value
UPDATE seller_applications 
SET updated_at = created_at 
WHERE updated_at IS NULL;

-- Step 3: Recreate the trigger function (if it doesn't exist)
CREATE OR REPLACE FUNCTION update_seller_applications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 4: Drop and recreate trigger
DROP TRIGGER IF EXISTS update_seller_applications_updated_at_trigger ON seller_applications;

CREATE TRIGGER update_seller_applications_updated_at_trigger
  BEFORE UPDATE ON seller_applications
  FOR EACH ROW
  EXECUTE FUNCTION update_seller_applications_updated_at();

-- Step 5: Verify
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'seller_applications'
ORDER BY ordinal_position;
