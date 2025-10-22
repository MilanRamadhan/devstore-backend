// scripts/makeAdmin.js
// Script to promote a user to admin role

import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, "../.env") });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function makeAdmin(emailOrId) {
  try {
    console.log("\n🔧 Making user admin:", emailOrId);
    console.log("━".repeat(60));

    let userId = emailOrId;

    // If it looks like an email, find the user
    if (emailOrId.includes("@")) {
      console.log("📧 Searching for user with email:", emailOrId);

      const { data: profile, error: profileError } = await supabase.from("profiles").select("id, email, display_name, role").eq("email", emailOrId).single();

      if (profileError || !profile) {
        console.error("❌ User not found with email:", emailOrId);
        console.error("Error:", profileError?.message);
        process.exit(1);
      }

      userId = profile.id;
      console.log("✅ Found user:");
      console.log("   ID:", profile.id);
      console.log("   Email:", profile.email);
      console.log("   Name:", profile.display_name);
      console.log("   Current Role:", profile.role);
    }

    // Update profile to admin
    console.log("\n📝 Updating profile to admin role...");
    const { data: updated, error: updateError } = await supabase.from("profiles").update({ role: "admin" }).eq("id", userId).select().single();

    if (updateError) {
      console.error("❌ Failed to update profile:", updateError.message);
      process.exit(1);
    }

    console.log("✅ Profile updated successfully!");
    console.log("━".repeat(60));
    console.log("\n🎉 User is now an admin!");
    console.log("   ID:", updated.id);
    console.log("   Email:", updated.email);
    console.log("   Name:", updated.display_name);
    console.log("   Role:", updated.role);
    console.log("\n💡 They can now access admin endpoints at /api/admin/*");
    console.log("━".repeat(60));
    console.log("\n");
  } catch (error) {
    console.error("💥 Unexpected error:", error);
    process.exit(1);
  }
}

// Get email/ID from command line
const emailOrId = process.argv[2];

if (!emailOrId) {
  console.log("\n📖 Usage:");
  console.log("   node scripts/makeAdmin.js <email-or-user-id>");
  console.log("\n📝 Examples:");
  console.log("   node scripts/makeAdmin.js admin@example.com");
  console.log("   node scripts/makeAdmin.js 123e4567-e89b-12d3-a456-426614174000");
  console.log("\n");
  process.exit(1);
}

makeAdmin(emailOrId);
