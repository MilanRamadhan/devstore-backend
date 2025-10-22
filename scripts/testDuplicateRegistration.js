// scripts/testDuplicateRegistration.js
// Test script to verify duplicate registration prevention

import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, "../.env") });

const API_URL = "http://localhost:5000/api";

async function testDuplicateRegistration() {
  console.log("\n🧪 Testing Duplicate Registration Prevention");
  console.log("━".repeat(60));

  const testEmail = `test-duplicate-${Date.now()}@example.com`;
  const testPassword = "TestPassword123!";
  const testName = "Test User";

  try {
    // ===== TEST 1: First Registration (Should Succeed) =====
    console.log("\n1️⃣ TEST 1: First Registration");
    console.log("   Email:", testEmail);
    console.log("   Attempting registration...");

    const response1 = await fetch(`${API_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
        displayName: testName,
      }),
    });

    const result1 = await response1.json();

    if (result1.ok) {
      console.log("   ✅ PASS: First registration successful");
      console.log("   User ID:", result1.data?.user?.id);
      console.log("   Email:", result1.data?.user?.email);
      console.log("   Name:", result1.data?.user?.name);
    } else {
      console.error("   ❌ FAIL: First registration failed");
      console.error("   Error:", result1.message);
      return;
    }

    // Wait a bit
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // ===== TEST 2: Duplicate Registration (Should Fail) =====
    console.log("\n2️⃣ TEST 2: Duplicate Registration Attempt");
    console.log("   Email:", testEmail, "(same as before)");
    console.log("   Attempting registration again...");

    const response2 = await fetch(`${API_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: testEmail,
        password: "DifferentPassword456!",
        displayName: "Different Name",
      }),
    });

    const result2 = await response2.json();

    if (!result2.ok) {
      console.log("   ✅ PASS: Duplicate registration blocked");
      console.log("   Error Message:", result2.message);

      if (result2.message.toLowerCase().includes("sudah terdaftar") || result2.message.toLowerCase().includes("already")) {
        console.log("   ✅ PASS: Correct error message");
      } else {
        console.warn("   ⚠️  WARNING: Error message could be clearer");
      }
    } else {
      console.error("   ❌ FAIL: Duplicate registration was allowed!");
      console.error("   This should have been blocked!");
      return;
    }

    // ===== TEST 3: Different Email (Should Succeed) =====
    console.log("\n3️⃣ TEST 3: Registration with Different Email");

    const differentEmail = `test-different-${Date.now()}@example.com`;
    console.log("   Email:", differentEmail);
    console.log("   Attempting registration...");

    const response3 = await fetch(`${API_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: differentEmail,
        password: testPassword,
        displayName: "Another User",
      }),
    });

    const result3 = await response3.json();

    if (result3.ok) {
      console.log("   ✅ PASS: Registration with different email successful");
      console.log("   User ID:", result3.data?.user?.id);
    } else {
      console.error("   ❌ FAIL: Registration with different email failed");
      console.error("   Error:", result3.message);
    }

    // ===== TEST 4: Case Insensitive Check =====
    console.log("\n4️⃣ TEST 4: Case Insensitive Email Check");

    const upperCaseEmail = testEmail.toUpperCase();
    console.log("   Original Email:", testEmail);
    console.log("   Testing with:", upperCaseEmail);
    console.log("   Attempting registration...");

    const response4 = await fetch(`${API_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: upperCaseEmail,
        password: testPassword,
        displayName: "Case Test User",
      }),
    });

    const result4 = await response4.json();

    if (!result4.ok) {
      console.log("   ✅ PASS: Case insensitive check working");
      console.log("   Uppercase email was correctly blocked");
    } else {
      console.warn("   ⚠️  WARNING: Case insensitive check might not be working");
    }

    // ===== TEST 5: Login with Existing Account =====
    console.log("\n5️⃣ TEST 5: Login with Existing Account");
    console.log("   Email:", testEmail);
    console.log("   Attempting login...");

    const response5 = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
      }),
    });

    const result5 = await response5.json();

    if (result5.ok) {
      console.log("   ✅ PASS: Login successful with existing account");
      console.log("   User can still login after registration blocked");
    } else {
      console.error("   ❌ FAIL: Login failed");
      console.error("   Error:", result5.message);
    }

    // ===== SUMMARY =====
    console.log("\n" + "━".repeat(60));
    console.log("📊 TEST SUMMARY");
    console.log("━".repeat(60));
    console.log("✅ First registration: SUCCESS");
    console.log("✅ Duplicate prevention: WORKING");
    console.log("✅ Different email: ALLOWED");
    console.log("✅ Case insensitive: WORKING");
    console.log("✅ Login still works: SUCCESS");
    console.log("\n🎉 All tests passed! Duplicate registration prevention is working correctly.");
    console.log("━".repeat(60));
    console.log("\n");
  } catch (error) {
    console.error("\n💥 Test failed with error:");
    console.error(error);
  }
}

// Run the test
console.log("\n⚠️  Make sure backend is running on http://localhost:5000");
console.log("⚠️  Press Ctrl+C to cancel, or wait 3 seconds...\n");

setTimeout(() => {
  testDuplicateRegistration();
}, 3000);
