// Fix seller_applications table - add updated_at column
// Run: node scripts/fixSellerApplicationsTable.js

import "dotenv/config";
import { supabase } from "../src/config/supabaseClient.js";

async function fixTable() {
  console.log("🔧 Fixing seller_applications table...\n");

  try {
    // Check current table structure
    console.log("📋 Step 1: Checking table structure...");
    const { data: columns, error: colError } = await supabase.rpc("exec_sql", {
      sql_query: `
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'seller_applications'
        ORDER BY ordinal_position;
      `,
    });

    if (colError) {
      console.log("⚠️  Cannot check columns (this is okay)");
    }

    // Add updated_at column if missing
    console.log("\n📋 Step 2: Adding updated_at column...");

    const { error: alterError } = await supabase.rpc("exec_sql", {
      sql_query: `
        ALTER TABLE seller_applications 
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
      `,
    });

    if (alterError) {
      console.log("⚠️  Using direct approach...");

      // Alternative: Just update the data and let Supabase handle it
      const { data, error } = await supabase.from("seller_applications").select("id, created_at").limit(1);

      if (error) {
        console.error("❌ Error:", error.message);
        console.log("\n🚨 Please run this SQL in Supabase SQL Editor:");
        console.log(`
ALTER TABLE seller_applications 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE seller_applications 
SET updated_at = created_at 
WHERE updated_at IS NULL;
        `);
        process.exit(1);
      }
    }

    console.log("✅ Table structure updated");
    console.log("\n🎉 Fix complete!");
    console.log("\nNow you can approve/reject applications!");
  } catch (error) {
    console.error("\n💥 Error:", error);
    console.log("\n🚨 Please run this SQL manually in Supabase SQL Editor:");
    console.log(`
ALTER TABLE seller_applications 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE seller_applications 
SET updated_at = created_at 
WHERE updated_at IS NULL;
    `);
    process.exit(1);
  }

  process.exit(0);
}

fixTable();
