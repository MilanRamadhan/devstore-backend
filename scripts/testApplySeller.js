// Test apply seller endpoint
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("❌ Missing environment variables:");
  console.error("SUPABASE_URL:", supabaseUrl ? "✅" : "❌");
  console.error("SUPABASE_SERVICE_KEY:", supabaseServiceKey ? "✅" : "❌");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function testApplySeller() {
  console.log("🧪 Testing seller application insert...\n");

  const testData = {
    user_id: "952dc450-ffc6-47fd-a0f7-18c48e371054", // Replace with actual user ID
    store_name: "Test Store",
    payout_bank: "BCA",
    payout_account: "1234567890",
    bio: "Test bio",
    status: "pending",
  };

  console.log("📝 Attempting to insert:", testData);

  try {
    const { data, error } = await supabase.from("seller_applications").insert([testData]).select().single();

    if (error) {
      console.error("\n❌ INSERT FAILED:");
      console.error("Code:", error.code);
      console.error("Message:", error.message);
      console.error("Details:", error.details);
      console.error("Hint:", error.hint);
      console.error("\nFull error:", JSON.stringify(error, null, 2));

      if (error.message.includes("updated_at") || error.code === "42703") {
        console.log("\n🔧 SOLUTION: Run this SQL in Supabase SQL Editor:");
        console.log(`
ALTER TABLE seller_applications 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE seller_applications 
SET updated_at = created_at 
WHERE updated_at IS NULL;

DROP TRIGGER IF EXISTS update_seller_applications_updated_at_trigger ON seller_applications;
        `);
      }
    } else {
      console.log("\n✅ SUCCESS! Application created:");
      console.log("ID:", data.id);
      console.log("Status:", data.status);
      console.log("\nCleaning up test data...");

      // Delete test data
      await supabase.from("seller_applications").delete().eq("id", data.id);
      console.log("✅ Test data cleaned up!");
    }
  } catch (e) {
    console.error("\n💥 EXCEPTION:", e);
  }
}

testApplySeller();
