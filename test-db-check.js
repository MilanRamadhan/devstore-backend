// Quick database check script
import { supabase } from "./src/config/supabaseClient.js";

async function checkDatabase() {
  console.log("🔍 Checking database state...\n");

  // 1. Check products with seller_id
  const { data: products, error: prodErr } = await supabase.from("products").select("id, title, seller_id").limit(10);

  if (prodErr) {
    console.error("❌ Products error:", prodErr);
  } else {
    console.log(`📦 Products (${products.length}):`);
    products.forEach((p) => {
      console.log(`  - ${p.title} (ID: ${p.id.substring(0, 8)}..., Seller: ${p.seller_id?.substring(0, 8) || "NULL"}...)`);
    });
  }

  console.log();

  // 2. Check orders
  const { data: orders, error: ordErr } = await supabase.from("orders").select("id, buyer_id, status, created_at").order("created_at", { ascending: false }).limit(5);

  if (ordErr) {
    console.error("❌ Orders error:", ordErr);
  } else {
    console.log(`🛒 Recent Orders (${orders.length}):`);
    orders.forEach((o) => {
      console.log(`  - Order ${o.id.substring(0, 8)}... - Status: ${o.status} - Buyer: ${o.buyer_id.substring(0, 8)}...`);
    });
  }

  console.log();

  // 3. Check order_items
  const { data: items, error: itemErr } = await supabase
    .from("order_items")
    .select(
      `
      id,
      order_id,
      product_id,
      delivery,
      created_at,
      product:products(title, seller_id)
    `
    )
    .order("created_at", { ascending: false })
    .limit(10);

  if (itemErr) {
    console.error("❌ Order Items error:", itemErr);
  } else {
    console.log(`📋 Recent Order Items (${items.length}):`);
    items.forEach((i) => {
      console.log(`  - Item ${i.id.substring(0, 8)}... - Order: ${i.order_id.substring(0, 8)}... - Product: ${i.product?.title || "N/A"} - Seller: ${i.product?.seller_id?.substring(0, 8) || "NULL"}...`);
    });
  }

  console.log();

  // 4. Check users (profiles table)
  const { data: profiles, error: profErr } = await supabase.from("profiles").select("id, email, role").limit(10);

  if (profErr) {
    console.error("❌ Profiles error:", profErr);
  } else {
    console.log(`👥 Users (${profiles.length}):`);
    profiles.forEach((p) => {
      console.log(`  - ${p.email} (Role: ${p.role || "buyer"}) - ID: ${p.id.substring(0, 8)}...`);
    });
  }

  console.log("\n✅ Database check complete!");
}

checkDatabase().catch(console.error);
