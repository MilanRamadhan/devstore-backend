// Script untuk menjalankan migration dual_delivery_mode.sql
// Run: node src/scripts/runDualDeliveryMigration.js

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import pg from "pg";
import "dotenv/config";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigration() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || `postgresql://postgres.${process.env.SUPABASE_PROJECT_REF}:${process.env.SUPABASE_DB_PASSWORD}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`,
    ssl: { rejectUnauthorized: false },
  });

  try {
    console.log("🚀 Starting migration: dual_delivery_mode.sql\n");

    // Connect to database
    console.log("📡 Connecting to database...");
    await client.connect();
    console.log("✅ Connected!\n");

    // Read SQL file
    const migrationPath = join(__dirname, "../../migrations/dual_delivery_mode.sql");
    const sql = readFileSync(migrationPath, "utf-8");

    console.log("📄 Migration file loaded:", migrationPath);
    console.log("📏 SQL size:", (sql.length / 1024).toFixed(2), "KB\n");

    // Execute SQL
    console.log("⏳ Executing SQL...\n");

    const result = await client.query(sql);

    console.log("✅ Migration completed successfully!\n");

    // Verify tables created
    console.log("🔍 Verifying tables...\n");

    const verifyQuery = `
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name IN ('order_items', 'deliverables')
      ORDER BY table_name;
    `;

    const { rows: tables } = await client.query(verifyQuery);
    console.log("✅ Tables found:");
    tables.forEach((t) => console.log(`   - ${t.table_name}`));

    // Verify products columns
    console.log("\n🔍 Verifying products columns...\n");

    const columnsQuery = `
      SELECT column_name, data_type, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
      AND table_name = 'products'
      AND column_name IN ('delivery', 'asset_path', 'license', 'requires_brief', 'custom_eta_days')
      ORDER BY column_name;
    `;

    const { rows: columns } = await client.query(columnsQuery);
    console.log("✅ Products columns:");
    columns.forEach((c) => console.log(`   - ${c.column_name} (${c.data_type})`));

    console.log("\n🎉 Migration complete! You can now:");
    console.log("1. Create products with delivery='instant' or delivery='custom'");
    console.log("2. Run 'node src/scripts/initStorage.js' to create storage buckets");
    console.log("3. Test the create product endpoint");
  } catch (e) {
    console.error("💥 Migration error:", e.message);
    console.error("\nError details:", e);
    process.exit(1);
  } finally {
    await client.end();
    console.log("\n📡 Database connection closed");
  }
}

runMigration();
