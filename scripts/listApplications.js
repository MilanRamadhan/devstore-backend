// List pending seller applications
// Run: node scripts/listApplications.js

import "dotenv/config";
import { supabase } from "../src/config/supabaseClient.js";

async function listApplications() {
  console.log("📋 Listing all seller applications...\n");

  try {
    const { data, error } = await supabase
      .from("seller_applications")
      .select(
        `
        *,
        profiles:user_id (
          email,
          display_name
        )
      `
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.error("❌ Error:", error);
      throw error;
    }

    if (!data || data.length === 0) {
      console.log("📭 No applications found");
      process.exit(0);
    }

    console.log(`Found ${data.length} application(s):\n`);

    data.forEach((app, index) => {
      console.log(`${index + 1}. ID: ${app.id}`);
      console.log(`   User: ${app.profiles?.email || "Unknown"} (${app.profiles?.display_name || "No name"})`);
      console.log(`   Store: ${app.store_name}`);
      console.log(`   Status: ${app.status}`);
      console.log(`   Created: ${new Date(app.created_at).toLocaleString()}`);
      console.log("");
    });

    const pending = data.filter((a) => a.status === "pending");
    if (pending.length > 0) {
      console.log(`\n⏰ ${pending.length} pending application(s)`);
      console.log("\nTo test approval, run:");
      console.log(`node scripts/testApprove.js ${pending[0].id}`);
    }
  } catch (error) {
    console.error("\n💥 Error:", error);
    process.exit(1);
  }

  process.exit(0);
}

listApplications();
