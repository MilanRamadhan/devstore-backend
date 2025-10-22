// scripts/debugSellerApplications.js
// Script to debug seller applications table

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

async function debugSellerApplications() {
  try {
    console.log("\n🔍 Debugging Seller Applications");
    console.log("━".repeat(60));

    // 1. Check seller_applications table
    console.log("\n1️⃣ Fetching all seller applications...");
    const { data: apps, error: appsError } = await supabase.from("seller_applications").select("*").order("created_at", { ascending: false });

    if (appsError) {
      console.error("❌ Error fetching applications:", appsError);
      console.error("   Message:", appsError.message);
      console.error("   Code:", appsError.code);
      console.error("   Details:", appsError.details);
      console.error("   Hint:", appsError.hint);
    } else {
      console.log(`✅ Found ${apps?.length || 0} seller applications`);
      if (apps && apps.length > 0) {
        console.log("\n📋 Applications:");
        apps.forEach((app, i) => {
          console.log(`\n   [${i + 1}] ID: ${app.id}`);
          console.log(`       User ID: ${app.user_id}`);
          console.log(`       Store: ${app.store_name}`);
          console.log(`       Status: ${app.status}`);
          console.log(`       Created: ${app.created_at}`);
        });
      }
    }

    // 2. Try to fetch with profiles JOIN
    console.log("\n2️⃣ Fetching applications with profiles JOIN...");
    const { data: appsWithProfiles, error: joinError } = await supabase
      .from("seller_applications")
      .select(
        `
        *,
        profiles!seller_applications_user_id_fkey (
          id,
          email,
          display_name
        )
      `
      )
      .order("created_at", { ascending: false });

    if (joinError) {
      console.error("❌ Error with JOIN query:", joinError);
      console.error("   Message:", joinError.message);
      console.error("   Code:", joinError.code);
      console.error("   Details:", joinError.details);
      console.error("   Hint:", joinError.hint);

      console.log("\n💡 This might be the cause of the 500 error!");
    } else {
      console.log(`✅ JOIN query successful: ${appsWithProfiles?.length || 0} results`);
      if (appsWithProfiles && appsWithProfiles.length > 0) {
        console.log("\n📋 Applications with profiles:");
        appsWithProfiles.forEach((app, i) => {
          console.log(`\n   [${i + 1}] ${app.store_name}`);
          console.log(`       User: ${app.profiles?.display_name || "Unknown"} (${app.profiles?.email || "Unknown"})`);
          console.log(`       Status: ${app.status}`);
        });
      }
    }

    // 3. Check for orphaned applications (user_id not in profiles)
    console.log("\n3️⃣ Checking for orphaned applications...");
    if (apps && apps.length > 0) {
      for (const app of apps) {
        const { data: profile, error: profileError } = await supabase.from("profiles").select("id, email, display_name").eq("id", app.user_id).single();

        if (profileError || !profile) {
          console.warn(`⚠️  Orphaned application found!`);
          console.warn(`    Application ID: ${app.id}`);
          console.warn(`    User ID: ${app.user_id}`);
          console.warn(`    Store Name: ${app.store_name}`);
          console.warn(`    → Profile does NOT exist for this user!`);
        }
      }
      console.log("✅ Orphan check complete");
    }

    // 4. Check profiles table
    console.log("\n4️⃣ Checking profiles table...");
    const { data: profiles, error: profilesError } = await supabase.from("profiles").select("id, email, display_name, role").order("created_at", { ascending: false }).limit(10);

    if (profilesError) {
      console.error("❌ Error fetching profiles:", profilesError);
    } else {
      console.log(`✅ Found ${profiles?.length || 0} profiles (showing last 10)`);
      if (profiles && profiles.length > 0) {
        console.log("\n👥 Recent profiles:");
        profiles.forEach((p, i) => {
          console.log(`   [${i + 1}] ${p.display_name} (${p.email}) - Role: ${p.role}`);
        });
      }
    }

    // 5. Try simple query without JOIN
    console.log("\n5️⃣ Testing simple query without JOIN...");
    const { data: simpleApps, error: simpleError } = await supabase.from("seller_applications").select("*").eq("status", "pending");

    if (simpleError) {
      console.error("❌ Error with simple query:", simpleError);
    } else {
      console.log(`✅ Simple query successful: ${simpleApps?.length || 0} pending applications`);
    }

    console.log("\n━".repeat(60));
    console.log("\n✅ Debug complete!\n");
  } catch (error) {
    console.error("💥 Unexpected error:", error);
    process.exit(1);
  }
}

debugSellerApplications();
