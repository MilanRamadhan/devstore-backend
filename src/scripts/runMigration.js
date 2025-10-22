// Script untuk menjalankan migration dual_delivery_mode.sql
// Run: node src/scripts/runMigration.js

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { supabase } from "../config/supabaseClient.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigration() {
  try {
    console.log("🚀 Starting migration: dual_delivery_mode.sql\n");

    // Read SQL file
    const migrationPath = join(__dirname, "../../migrations/dual_delivery_mode.sql");
    const sql = readFileSync(migrationPath, "utf-8");

    console.log("📄 Migration file loaded:", migrationPath);
    console.log("📏 SQL size:", (sql.length / 1024).toFixed(2), "KB\n");

    // Execute SQL
    console.log("⏳ Executing SQL...\n");

    const { data, error } = await supabase.rpc("exec_sql", { sql_query: sql });

    if (error) {
      console.error("❌ Migration failed:", error);
      process.exit(1);
    }

    console.log("✅ Migration completed successfully!\n");
    console.log("📊 Result:", data);

    // Verify tables created
    console.log("\n🔍 Verifying tables...\n");

    const { data: tables, error: verifyError } = await supabase.from("information_schema.tables").select("table_name").eq("table_schema", "public").in("table_name", ["order_items", "deliverables"]);

    if (verifyError) {
      console.error("❌ Verification failed:", verifyError);
    } else {
      console.log("✅ Tables verified:", tables);
    }

    console.log("\n🎉 Migration complete! You can now:");
    console.log("1. Run initializeStorageBuckets() to create storage buckets");
    console.log("2. Test checkout with dual delivery mode");
    console.log("3. Test instant download endpoints");
  } catch (e) {
    console.error("💥 Migration error:", e);
    process.exit(1);
  }
}

runMigration();
