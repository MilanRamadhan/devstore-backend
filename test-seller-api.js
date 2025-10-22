// Test seller orders API directly
import { supabase } from "./src/config/supabaseClient.js";

const SELLER_ID = "952dc450-ffc6-47fd-a0f7-18c48e371054"; // milanmulizar29@gmail.com

async function testSellerOrders() {
  console.log("🧪 Testing Seller Orders API\n");
  console.log(`📦 Seller ID: ${SELLER_ID}\n`);

  // Test 1: Check seller's products
  console.log("=== TEST 1: Seller's Products ===");
  const { data: products, error: prodErr } = await supabase.from("products").select("id, title, seller_id").eq("seller_id", SELLER_ID);

  if (prodErr) {
    console.error("❌ Error:", prodErr);
  } else {
    console.log(`✅ Found ${products.length} products:`);
    products.forEach((p) => console.log(`   - ${p.title}`));
  }

  console.log();

  // Test 2: Try original query (with inner join)
  console.log("=== TEST 2: Original Query (INNER JOIN) ===");
  const { data: items1, error: err1 } = await supabase
    .from("order_items")
    .select(
      `
      *,
      product:products!inner(id, title, delivery, seller_id),
      order:orders!inner(id, buyer_id, status, created_at, grand_total)
    `
    )
    .eq("product.seller_id", SELLER_ID);

  if (err1) {
    console.error("❌ Error:", err1.message);
    console.error("   Details:", err1.details);
    console.error("   Hint:", err1.hint);
  } else {
    console.log(`✅ Found ${items1?.length || 0} items`);
    if (items1 && items1.length > 0) {
      items1.forEach((i) => console.log(`   - ${i.product?.title} (Order: ${i.order?.status})`));
    }
  }

  console.log();

  // Test 3: Try with LEFT join
  console.log("=== TEST 3: LEFT JOIN Query ===");
  const { data: items2, error: err2 } = await supabase
    .from("order_items")
    .select(
      `
      *,
      product:products(id, title, delivery, seller_id),
      order:orders(id, buyer_id, status, created_at, grand_total)
    `
    )
    .eq("products.seller_id", SELLER_ID);

  if (err2) {
    console.error("❌ Error:", err2.message);
  } else {
    console.log(`✅ Found ${items2?.length || 0} items`);
    if (items2 && items2.length > 0) {
      items2.forEach((i) => console.log(`   - ${i.product?.title} (Order: ${i.order?.status})`));
    }
  }

  console.log();

  // Test 4: Fetch all and filter manually
  console.log("=== TEST 4: Fetch All + Filter ===");
  const { data: allItems, error: err3 } = await supabase
    .from("order_items")
    .select(
      `
      *,
      product:products(id, title, delivery, seller_id),
      order:orders(id, buyer_id, status, created_at, grand_total)
    `
    )
    .order("created_at", { ascending: false });

  if (err3) {
    console.error("❌ Error:", err3.message);
  } else {
    console.log(`✅ Fetched ${allItems?.length || 0} total items`);
    const filtered = allItems?.filter((item) => item.product?.seller_id === SELLER_ID) || [];
    console.log(`✅ After filtering: ${filtered.length} items for seller`);
    if (filtered.length > 0) {
      filtered.forEach((i) => console.log(`   - ${i.product?.title} (Order: ${i.order?.status})`));
    }
  }

  console.log("\n✅ Test complete!");
}

testSellerOrders().catch(console.error);
