// Test registration flow
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey);
const supabaseService = createClient(supabaseUrl, supabaseServiceKey);

async function testRegistration() {
  console.log("🧪 Testing Registration Flow\n");

  const testEmail = `testuser${Date.now()}@gmail.com`;
  const testPassword = "TestPassword123!";
  const testName = "Test User";

  console.log("Step 1: Register new user via Supabase Auth");
  console.log("Email:", testEmail);

  try {
    // Step 1: Register user
    const { data: signUpData, error: signUpError } = await supabaseAnon.auth.signUp({
      email: testEmail,
      password: testPassword,
      options: {
        data: {
          display_name: testName,
        },
      },
    });

    if (signUpError) {
      console.error("❌ SignUp Error:", signUpError.message);
      return;
    }

    console.log("✅ User registered in Auth");
    console.log("User ID:", signUpData.user?.id);
    console.log("Email:", signUpData.user?.email);
    console.log("Email Confirmed:", signUpData.user?.email_confirmed_at ? "Yes" : "No (check email)");

    if (!signUpData.user?.id) {
      console.error("❌ No user ID returned");
      return;
    }

    // Step 2: Check if profile was auto-created
    console.log("\nStep 2: Check if profile exists in profiles table");
    await new Promise((resolve) => setTimeout(resolve, 2000)); // Wait 2s for trigger

    const { data: profile, error: profileError } = await supabaseService.from("profiles").select("*").eq("id", signUpData.user.id).single();

    if (profileError) {
      console.error("❌ Profile not found:", profileError.message);
      console.log("\n⚠️  Profile was NOT auto-created by trigger!");
      console.log("Need to manually insert profile...");

      // Try manual insert
      const { data: insertData, error: insertError } = await supabaseService
        .from("profiles")
        .upsert(
          {
            id: signUpData.user.id,
            email: testEmail,
            display_name: testName,
            role: "buyer",
          },
          { onConflict: "id" }
        )
        .select()
        .single();

      if (insertError) {
        console.error("❌ Manual profile insert failed:", insertError.message);
      } else {
        console.log("✅ Profile manually created:", insertData);
      }
    } else {
      console.log("✅ Profile exists in database!");
      console.log("Profile:", profile);
    }

    // Step 3: List all users
    console.log("\nStep 3: List all profiles in database");
    const { data: allProfiles, error: listError } = await supabaseService.from("profiles").select("id, email, display_name, role, created_at").order("created_at", { ascending: false }).limit(5);

    if (listError) {
      console.error("❌ Failed to list profiles:", listError.message);
    } else {
      console.log(`\n📋 Latest ${allProfiles.length} profiles:`);
      allProfiles.forEach((p, i) => {
        console.log(`${i + 1}. ${p.email} - ${p.display_name || "No name"} (${p.role}) - ${new Date(p.created_at).toLocaleString()}`);
      });
    }

    // Cleanup
    console.log("\n🧹 Cleaning up test user...");
    await supabaseService.from("profiles").delete().eq("id", signUpData.user.id);
    console.log("✅ Test completed!");
  } catch (e) {
    console.error("\n💥 Exception:", e);
  }
}

testRegistration();
