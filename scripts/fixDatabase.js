// scripts/fixDatabase.js
// Fix database schema issues untuk seller_applications table
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function fixDatabase() {
  console.log("🔧 Starting database fix...\n");

  try {
    // Step 1: Check if updated_at column exists
    console.log("Step 1: Checking if updated_at column exists...");
    const { data: columns, error: colError } = await supabase.rpc("exec_sql", {
      sql: `
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'seller_applications' 
        AND column_name = 'updated_at';
      `,
    });

    if (colError) {
      console.log("⚠️  Cannot check column (RPC not available), trying alternative method...");

      // Alternative: Try to add column directly
      console.log("\nStep 2: Adding updated_at column...");
      const { error: alterError } = await supabase.rpc("exec_sql", {
        sql: `ALTER TABLE seller_applications ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();`,
      });

      if (alterError) {
        console.log("❌ Cannot add column via RPC. Please run SQL manually in Supabase SQL Editor:");
        console.log("\n--- Copy and paste this SQL in Supabase Dashboard → SQL Editor ---\n");
        console.log(`
-- Add updated_at column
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
        `);
        console.log("\n--- End of SQL ---\n");
        process.exit(1);
      }
    }

    console.log("✅ Database fix completed!");
    console.log("\n🧪 Testing seller application creation...");

    // Test: Try to create a test record
    const testUserId = "00000000-0000-0000-0000-000000000000"; // Dummy ID for test
    const { data: testData, error: testError } = await supabase
      .from("seller_applications")
      .insert([
        {
          user_id: testUserId,
          store_name: "Test Store",
          payout_bank: "BCA",
          payout_account: "1234567890",
          status: "pending",
        },
      ])
      .select()
      .single();

    if (testError) {
      console.error("❌ Test failed:", testError.message);
      console.log("\n⚠️  Please run the SQL manually (see above)");
    } else {
      console.log("✅ Test passed! Cleaning up...");
      // Delete test record
      await supabase.from("seller_applications").delete().eq("id", testData.id);
      console.log("✅ All done!");
    }
  } catch (e) {
    console.error("💥 Error:", e);
  }
}

fixDatabase();
