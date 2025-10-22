// Script to create admin user
// Run: node scripts/createAdmin.js

import "dotenv/config";
import { supabase, supabaseAnon } from "../src/config/supabaseClient.js";

async function createAdminUser() {
  const email = "admin@gmail.com";
  const password = "adminadmin";
  const displayName = "Administrator";

  console.log("🔧 Creating admin user...");
  console.log("Email:", email);
  console.log("Password:", password);

  try {
    // Step 1: Create user in Supabase Auth using admin API
    console.log("\n📝 Step 1: Creating user in auth.users...");

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        display_name: displayName,
      },
    });

    if (authError) {
      console.error("❌ Auth error:", authError);

      // Check if user already exists
      console.log("\n🔍 Checking if user already exists...");
      const { data: existingUser } = await supabase.auth.admin.listUsers();
      const user = existingUser?.users?.find((u) => u.email === email);

      if (user) {
        console.log("✅ User already exists:", user.id);

        // Update password
        console.log("\n🔄 Updating password...");
        const { error: updateError } = await supabase.auth.admin.updateUserById(user.id, {
          password,
        });

        if (updateError) {
          console.error("❌ Password update error:", updateError);
        } else {
          console.log("✅ Password updated successfully");
        }

        // Use existing user
        authData.user = user;
      } else {
        throw authError;
      }
    } else {
      console.log("✅ User created:", authData.user.id);
    }

    const userId = authData.user.id;

    // Step 2: Create/Update profile with admin role
    console.log("\n📝 Step 2: Creating/updating profile with admin role...");

    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        id: userId,
        email,
        display_name: displayName,
        role: "admin",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (profileError) {
      console.error("❌ Profile error:", profileError);
      throw profileError;
    }

    console.log("✅ Profile created/updated with admin role");

    // Step 3: Verify
    console.log("\n🔍 Step 3: Verifying admin user...");

    const { data: profile, error: verifyError } = await supabase.from("profiles").select("*").eq("id", userId).single();

    if (verifyError) {
      console.error("❌ Verify error:", verifyError);
      throw verifyError;
    }

    console.log("✅ Admin user verified:");
    console.log(JSON.stringify(profile, null, 2));

    // Step 4: Test login
    console.log("\n🔐 Step 4: Testing login...");

    const { data: loginData, error: loginError } = await supabaseAnon.auth.signInWithPassword({
      email,
      password,
    });

    if (loginError) {
      console.error("❌ Login test failed:", loginError);
      throw loginError;
    }

    console.log("✅ Login test successful!");
    console.log("User ID:", loginData.user.id);
    console.log("Email:", loginData.user.email);

    console.log("\n🎉 Admin user setup complete!");
    console.log("\n📋 Login credentials:");
    console.log("  Email:", email);
    console.log("  Password:", password);
    console.log("  Role: admin");
  } catch (error) {
    console.error("\n💥 Error creating admin user:", error);
    process.exit(1);
  }

  process.exit(0);
}

createAdminUser();
