// Script untuk initialize storage buckets
// Run: node src/scripts/initStorage.js

import { initializeStorageBuckets } from "../utils/storage.js";

async function main() {
  try {
    console.log("🚀 Initializing storage buckets...\n");

    await initializeStorageBuckets();

    console.log("\n✅ Storage buckets initialized!");
    console.log("\nBuckets created:");
    console.log("  📦 assets - For instant product files");
    console.log("  📦 deliverables - For custom order deliverables");
    console.log("\nBoth buckets are:");
    console.log("  🔒 Private (require signed URLs)");
    console.log("  📏 500MB file size limit");
    console.log("  🎯 Allowed file types: zip, pdf, png, jpg, etc.");
  } catch (e) {
    console.error("💥 Initialization error:", e);
    process.exit(1);
  }
}

main();
