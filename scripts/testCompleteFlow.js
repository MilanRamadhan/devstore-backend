// Test complete user registration and seller application flow
import { supabase, supabaseAnon } from "../src/config/supabaseClient.js";

const testEmail = `testuser${Date.now()}@gmail.com`;
const testPassword = "TestPassword123!";
const testName = "Test User Complete Flow";

console.log("\n🚀 Testing Complete User Flow");
console.log("=".repeat(60));

async function testCompleteFlow() {
  let userId = null;
  let accessToken = null;

  try {
    // ==================== STEP 1: REGISTER ====================
    console.log("\n📝 STEP 1: REGISTER NEW USER");
    console.log("-".repeat(60));
    console.log("Email:", testEmail);
    console.log("Password:", testPassword);

    const { data: signUpData, error: signUpError } = await supabaseAnon.auth.signUp({
      email: testEmail,
      password: testPassword,
      options: {
        data: { display_name: testName },
      },
    });

    if (signUpError) {
      console.error("❌ SignUp failed:", signUpError.message);
      return;
    }

    userId = signUpData.user.id;
    console.log("✅ User registered!");
    console.log("   User ID:", userId);
    console.log("   Email:", signUpData.user.email);
    console.log("   Email Confirmed:", signUpData.user.email_confirmed_at ? "Yes" : "No");

    // Auto-confirm email if not confirmed
    if (!signUpData.user.email_confirmed_at) {
      console.log("\n🔧 Auto-confirming email...");
      try {
        await supabase.auth.admin.updateUserById(userId, {
          email_confirm: true,
        });
        console.log("✅ Email auto-confirmed via admin API");
      } catch (confirmError) {
        console.warn("⚠️ Failed to auto-confirm:", confirmError.message);
        console.log("💡 Please disable email confirmation in Supabase Dashboard");
      }
    }

    // Create profile
    console.log("\n🔧 Creating profile...");
    const profileData = {
      id: userId,
      email: testEmail,
      display_name: testName,
      role: "buyer",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: profileResult, error: profileError } = await supabase.from("profiles").upsert(profileData, { onConflict: "id" }).select().single();

    if (profileError) {
      console.error("❌ Profile creation failed:", profileError.message);
    } else {
      console.log("✅ Profile created successfully");
      console.log("   ID:", profileResult.id);
      console.log("   Display Name:", profileResult.display_name);
      console.log("   Role:", profileResult.role);
    }

    // ==================== STEP 2: LOGIN ====================
    console.log("\n\n🔐 STEP 2: LOGIN");
    console.log("-".repeat(60));

    const { data: loginData, error: loginError } = await supabaseAnon.auth.signInWithPassword({
      email: testEmail,
      password: testPassword,
    });

    if (loginError) {
      console.error("❌ Login failed:", loginError.message);
      console.log("💡 Tip: Check if email confirmation is disabled in Supabase Dashboard");
      return;
    }

    accessToken = loginData.session.access_token;
    console.log("✅ Login successful!");
    console.log("   Access Token:", accessToken.substring(0, 20) + "...");
    console.log("   User ID:", loginData.user.id);

    // ==================== STEP 3: GET PROFILE ====================
    console.log("\n\n👤 STEP 3: GET PROFILE");
    console.log("-".repeat(60));

    const { data: profile, error: getProfileError } = await supabase.from("profiles").select("*").eq("id", userId).single();

    if (getProfileError) {
      console.error("❌ Get profile failed:", getProfileError.message);
    } else {
      console.log("✅ Profile retrieved:");
      console.log("   Display Name:", profile.display_name);
      console.log("   Email:", profile.email);
      console.log("   Role:", profile.role);
      console.log("   Store Name:", profile.store_name || "null");
    }

    // ==================== STEP 4: APPLY SELLER ====================
    console.log("\n\n🏪 STEP 4: APPLY AS SELLER");
    console.log("-".repeat(60));

    const applicationData = {
      user_id: userId,
      store_name: "Test Store " + Date.now(),
      payout_bank: "BCA",
      payout_account: "1234567890",
      bio: "Test store for testing purposes",
      status: "pending",
    };

    console.log("Application data:", applicationData);

    const { data: appResult, error: appError } = await supabase.from("seller_applications").insert([applicationData]).select().single();

    if (appError) {
      console.error("❌ Seller application failed:", appError.message);
      console.error("   Code:", appError.code);
      console.error("   Details:", appError.details);
      console.error("   Hint:", appError.hint);

      if (appError.code === "23503") {
        console.log("\n💡 Foreign key constraint error!");
        console.log("   This means the profile doesn't exist in the database.");
        console.log("   Possible causes:");
        console.log("   1. Profile creation failed in Step 1");
        console.log("   2. Database trigger not set up properly");
        console.log("   3. Using wrong user_id");
      }
    } else {
      console.log("✅ Seller application submitted!");
      console.log("   Application ID:", appResult.id);
      console.log("   Store Name:", appResult.store_name);
      console.log("   Status:", appResult.status);
    }

    // ==================== STEP 5: CHECK ALL PROFILES ====================
    console.log("\n\n📋 STEP 5: LIST ALL PROFILES");
    console.log("-".repeat(60));

    const { data: allProfiles, error: listError } = await supabase.from("profiles").select("id, email, display_name, role, store_name").order("created_at", { ascending: false }).limit(5);

    if (listError) {
      console.error("❌ List profiles failed:", listError.message);
    } else {
      console.log(`✅ Found ${allProfiles.length} profiles (showing latest 5):`);
      allProfiles.forEach((p, i) => {
        console.log(`\n   ${i + 1}. ${p.display_name} (${p.email})`);
        console.log(`      Role: ${p.role}`);
        console.log(`      Store: ${p.store_name || "none"}`);
      });
    }

    // ==================== STEP 6: CHECK SELLER APPLICATIONS ====================
    console.log("\n\n📋 STEP 6: LIST SELLER APPLICATIONS");
    console.log("-".repeat(60));

    const { data: allApps, error: appsError } = await supabase.from("seller_applications").select("id, store_name, status, created_at").order("created_at", { ascending: false }).limit(5);

    if (appsError) {
      console.error("❌ List applications failed:", appsError.message);
    } else {
      console.log(`✅ Found ${allApps.length} applications (showing latest 5):`);
      allApps.forEach((app, i) => {
        const date = new Date(app.created_at).toLocaleString("id-ID");
        console.log(`\n   ${i + 1}. ${app.store_name}`);
        console.log(`      Status: ${app.status}`);
        console.log(`      Created: ${date}`);
      });
    }

    console.log("\n\n" + "=".repeat(60));
    console.log("✅ COMPLETE FLOW TEST FINISHED!");
    console.log("=".repeat(60));
    console.log("\n💡 IMPORTANT NOTES:");
    console.log("   1. If login fails: Disable email confirmation in Supabase Dashboard");
    console.log("   2. If seller application fails: Check foreign key constraint");
    console.log("   3. Profile must exist before applying as seller");
    console.log("\n📖 See DISABLE_EMAIL_CONFIRMATION.md for detailed instructions");
    console.log("\n");
  } catch (error) {
    console.error("\n💥 Unexpected error:", error);
    console.error("Stack:", error.stack);
  }
}

// Run the test
testCompleteFlow()
  .then(() => {
    console.log("\n✨ Test script completed\n");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n❌ Test script failed:", error);
    process.exit(1);
  });
