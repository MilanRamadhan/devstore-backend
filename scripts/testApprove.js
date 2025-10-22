// Test approve seller application
// Run: node scripts/testApprove.js

import "dotenv/config";
import { supabase } from "../src/config/supabaseClient.js";

async function testApprove() {
  const applicationId = process.argv[2];

  if (!applicationId) {
    console.error("❌ Usage: node scripts/testApprove.js <application-id>");
    process.exit(1);
  }

  console.log("🧪 Testing approve seller application:", applicationId);

  try {
    // Step 1: Get application
    console.log("\n📋 Step 1: Fetching application...");
    const { data: app, error: appError } = await supabase.from("seller_applications").select("*").eq("id", applicationId).single();

    if (appError) {
      console.error("❌ Error fetching application:", appError);
      throw appError;
    }

    if (!app) {
      console.error("❌ Application not found");
      process.exit(1);
    }

    console.log("✅ Application found:");
    console.log(JSON.stringify(app, null, 2));

    // Step 2: Update application status
    console.log("\n📋 Step 2: Updating application status...");
    const { error: updateError } = await supabase
      .from("seller_applications")
      .update({
        status: "approved",
        reviewed_at: new Date().toISOString(),
        // Don't set reviewed_by for testing
      })
      .eq("id", applicationId);

    if (updateError) {
      console.error("❌ Error updating application:", updateError);
      throw updateError;
    }

    console.log("✅ Application status updated");

    // Step 3: Update profile to seller
    console.log("\n📋 Step 3: Updating profile to seller...");
    const { error: profileError } = await supabase
      .from("profiles")
      .update({
        role: "seller",
        store_name: app.store_name,
        payout_bank: app.payout_bank,
        payout_account: app.payout_account,
        bio: app.bio,
      })
      .eq("id", app.user_id);

    if (profileError) {
      console.error("❌ Error updating profile:", profileError);
      throw profileError;
    }

    console.log("✅ Profile updated to seller");

    // Step 4: Verify
    console.log("\n📋 Step 4: Verifying changes...");
    const { data: profile } = await supabase.from("profiles").select("*").eq("id", app.user_id).single();

    console.log("✅ Profile after update:");
    console.log(JSON.stringify(profile, null, 2));

    console.log("\n🎉 Test successful!");
    console.log("User", app.user_id, "is now a seller!");
  } catch (error) {
    console.error("\n💥 Test failed:", error);
    process.exit(1);
  }

  process.exit(0);
}

testApprove();
