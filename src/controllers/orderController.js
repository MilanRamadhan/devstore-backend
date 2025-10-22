// src/controllers/orderController.js
// DUAL DELIVERY MODE: Support instant & custom orders
import { supabase } from "../config/supabaseClient.js";
import { ok, created, badRequest, serverError, notFound, forbidden } from "../utils/response.js";
import { createSignedUrl, getInstantAssetPath } from "../utils/storage.js";

/**
 * CREATE ORDER - Checkout (Dual Mode)
 * Body: { items: [{ product_id, quantity, brief? }] }
 *
 * Flow:
 * 1. Fetch products & detect delivery mode
 * 2. Calculate totals
 * 3. Create order dengan status PENDING_PAYMENT
 * 4. Create order_items per product
 * 5. Return order_id (nanti payment updates status)
 */
export async function checkout(req, res) {
  try {
    const userId = req.user.id;
    const { items = [] } = req.body || {};

    console.log("📥 Checkout Request (Dual Mode):", {
      user: userId,
      itemsCount: items.length,
    });

    if (!Array.isArray(items) || items.length === 0) {
      return badRequest(res, "Items array required and cannot be empty");
    }

    // Validate items structure
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.product_id) {
        return badRequest(res, `Item ${i}: product_id required`);
      }
      if (!item.quantity || item.quantity < 1) {
        return badRequest(res, `Item ${i}: quantity must be >= 1`);
      }
    }

    // 1) Fetch products
    const productIds = items.map((it) => it.product_id);
    const { data: products, error: prodErr } = await supabase.from("products").select("id, title, base_price, delivery, asset_path, requires_brief, custom_eta_days").in("id", productIds);

    if (prodErr) {
      console.error("❌ Failed to fetch products:", prodErr);
      return serverError(res, prodErr);
    }

    if (products.length !== productIds.length) {
      return badRequest(res, "Some products not found");
    }

    // 2) Calculate totals & prepare order items
    let subtotal = 0;
    let hasMissingBrief = false;

    const normalizedItems = items.map((it) => {
      const product = products.find((p) => p.id === it.product_id);
      if (!product) throw new Error(`Product ${it.product_id} not found`);

      // TODO: Add addon price calculation
      const unitPrice = product.base_price;
      const total = unitPrice * it.quantity;
      subtotal += total;

      // ✅ JANGAN throw error - track saja bahwa ada brief yang kurang
      if (product.delivery === "custom" && product.requires_brief && !it.brief) {
        hasMissingBrief = true;
        console.log(`⚠️ Product ${product.title} requires brief but none provided - will set status REQUIRES_BRIEF`);
      }

      return {
        product_id: product.id,
        quantity: it.quantity,
        unit_price: unitPrice,
        delivery: product.delivery,
        brief: it.brief || null,
        add_on_ids: it.add_on_ids || [],
        requires_brief: product.requires_brief || false,
      };
    });

    const platformFee = Math.round(subtotal * 0.1); // 10%
    const tax = Math.round((subtotal + platformFee) * 0.11); // 11% PPN
    const grossAmount = subtotal + platformFee + tax;

    // 3) Create order
    // ✅ Status: REQUIRES_BRIEF jika ada custom product yang butuh brief
    const initialStatus = hasMissingBrief ? "REQUIRES_BRIEF" : "PENDING_PAYMENT";

    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .insert({
        buyer_id: userId,
        subtotal,
        platform_fee: platformFee,
        tax,
        grand_total: grossAmount,
        gross_amount: grossAmount,
        status: initialStatus,
      })
      .select("*")
      .single();

    if (orderErr) {
      console.error("❌ Failed to create order:", orderErr);
      return serverError(res, orderErr);
    }

    console.log("✅ Order created:", order.id, "- Status:", order.status);

    // 4) Create order_items
    const itemsToInsert = normalizedItems.map((it) => ({
      order_id: order.id,
      product_id: it.product_id,
      quantity: it.quantity,
      unit_price: it.unit_price,
      delivery: it.delivery,
      brief: it.brief,
      add_on_ids: it.add_on_ids,
      // ✅ Set custom_status based on brief requirement
      custom_status: it.delivery === "custom" ? (it.requires_brief && !it.brief ? "waiting_brief" : "pending") : null,
    }));

    // ✅ Use service key with bypassing RLS for INSERT
    // Service key should bypass RLS, but we need to ensure it's working
    const { data: insertedItems, error: itemsErr } = await supabase.from("order_items").insert(itemsToInsert).select("*");

    if (itemsErr) {
      console.error("❌ Failed to insert order items:", itemsErr);
      console.error("❌ RLS Error details:", itemsErr.details, itemsErr.hint);
      // Rollback order?
      await supabase.from("orders").delete().eq("id", order.id);
      return serverError(res, itemsErr);
    }

    console.log("✅ Order items created:", insertedItems.length);
    console.log(
      "📦 Order items details:",
      insertedItems.map((i) => ({ id: i.id, product_id: i.product_id, order_id: i.order_id, delivery: i.delivery }))
    );

    // TODO: Integrate Midtrans - create snap token
    // For now, return order_id
    // const snapToken = await createMidtransTransaction(order);

    return created(res, {
      order_id: order.id,
      status: order.status,
      gross_amount: grossAmount,
      requires_brief: hasMissingBrief, // ✅ Flag untuk frontend
      message: hasMissingBrief ? "Order created. Please provide brief for custom products before payment." : "Order created successfully",
      // snap_token: snapToken, // TODO
      items: insertedItems,
    });
  } catch (e) {
    console.error("💥 Checkout error:", e);
    return serverError(res, e.message || e);
  }
}

/**
 * SIMULATE PAYMENT SUCCESS (untuk testing tanpa Midtrans)
 * POST /api/orders/:orderId/simulate-payment
 *
 * Nanti dihapus setelah Midtrans integration
 */
export async function simulatePayment(req, res) {
  try {
    const { orderId } = req.params;
    const userId = req.user.id;

    // Verify order belongs to user
    const { data: order, error: orderErr } = await supabase.from("orders").select("*").eq("id", orderId).eq("buyer_id", userId).single();

    if (orderErr || !order) {
      return notFound(res, "Order not found");
    }

    if (order.status !== "PENDING_PAYMENT") {
      return badRequest(res, "Order already processed");
    }

    // Update order status to PAID
    await supabase.from("orders").update({ status: "PAID" }).eq("id", orderId);

    // Fetch order items
    const { data: items, error: itemsErr } = await supabase.from("order_items").select("*, products(asset_path, requires_brief, delivery)").eq("order_id", orderId);

    if (itemsErr) {
      return serverError(res, itemsErr);
    }

    // Process each item based on delivery mode
    for (const item of items) {
      if (item.delivery === "instant" && item.products?.asset_path) {
        // INSTANT: Set download path
        await supabase
          .from("order_items")
          .update({
            download_path: item.products.asset_path,
            download_expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
          })
          .eq("id", item.id);
      } else if (item.delivery === "custom") {
        // CUSTOM: Set status based on brief requirement
        const nextStatus = item.products?.requires_brief && !item.brief ? "REQUIRES_BRIEF" : "IN_PROGRESS";

        await supabase
          .from("order_items")
          .update({
            custom_status: item.products?.requires_brief && !item.brief ? "waiting_brief" : "in_progress",
          })
          .eq("id", item.id);

        // Update order status if needed
        await supabase.from("orders").update({ status: nextStatus }).eq("id", orderId);
      }
    }

    // If all items are instant, mark order as COMPLETED
    const allInstant = items.every((it) => it.delivery === "instant");
    if (allInstant) {
      await supabase.from("orders").update({ status: "COMPLETED" }).eq("id", orderId);
    }

    console.log("✅ Payment simulated for order:", orderId);

    return ok(res, {
      message: "Payment simulated successfully",
      order_id: orderId,
      status: allInstant ? "COMPLETED" : "PAID",
    });
  } catch (e) {
    console.error("💥 Simulate payment error:", e);
    return serverError(res, e);
  }
}

/**
 * GET MY ORDERS
 */
export async function myOrders(req, res) {
  try {
    const buyerId = req.user.id;

    const { data, error } = await supabase
      .from("orders")
      .select(
        `
        *,
        order_items(*, products(title, delivery, asset_path))
      `
      )
      .eq("buyer_id", buyerId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("❌ Failed to fetch orders:", error);
      return serverError(res, error);
    }

    return ok(res, data || []);
  } catch (e) {
    console.error("💥 myOrders error:", e);
    return serverError(res, e);
  }
}

/**
 * GET ORDER DETAIL
 */
export async function orderDetail(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    console.log(`📦 Fetching order detail for user ${userId}, order ${id}`);

    const { data, error } = await supabase
      .from("orders")
      .select(
        `
        *,
        order_items(
          *, 
          products(id, title, delivery, asset_path, requires_brief, seller_id),
          deliverables(*)
        )
      `
      )
      .eq("id", id)
      .single();

    if (error || !data) {
      console.error("❌ Order not found:", error);
      return notFound(res, "Order not found");
    }

    // Check if user is buyer OR seller of any item in this order
    const isBuyer = data.buyer_id === userId;
    const isSeller = data.order_items?.some((item) => item.products?.seller_id === userId);

    console.log(`🔍 Access check: isBuyer=${isBuyer}, isSeller=${isSeller}`);

    if (!isBuyer && !isSeller) {
      console.error("❌ Forbidden: User is neither buyer nor seller");
      return forbidden(res, "You don't have access to this order");
    }

    return ok(res, data);
  } catch (e) {
    console.error("💥 orderDetail error:", e);
    return serverError(res, e);
  }
}

/**
 * DOWNLOAD INSTANT FILE
 * GET /api/orders/:orderId/items/:itemId/download
 */
export async function downloadInstant(req, res) {
  try {
    const userId = req.user.id;
    const { orderId, itemId } = req.params;

    // Fetch order item with order info
    const { data: item, error } = await supabase
      .from("order_items")
      .select(
        `
        *,
        orders!inner(buyer_id, status)
      `
      )
      .eq("id", itemId)
      .eq("order_id", orderId)
      .single();

    if (error || !item) {
      return notFound(res, "Order item not found");
    }

    // Verify ownership
    if (item.orders.buyer_id !== userId) {
      return forbidden(res, "Not your order");
    }

    // Verify payment status
    if (!["PAID", "COMPLETED", "DELIVERED"].includes(item.orders.status)) {
      return badRequest(res, "Order not paid yet");
    }

    // Verify instant delivery
    if (item.delivery !== "instant") {
      return badRequest(res, "This is not an instant delivery item");
    }

    if (!item.download_path) {
      return badRequest(res, "Download not available yet");
    }

    // Generate signed URL (valid 15 minutes)
    const signedUrl = await createSignedUrl("assets", item.download_path, 15 * 60);

    // Increment download count
    await supabase
      .from("order_items")
      .update({
        download_count: (item.download_count || 0) + 1,
      })
      .eq("id", itemId);

    console.log(`✅ Download link generated for item ${itemId} (count: ${(item.download_count || 0) + 1})`);

    // Redirect to signed URL or return JSON
    return res.redirect(signedUrl);
    // Or: return ok(res, { download_url: signedUrl });
  } catch (e) {
    console.error("💥 downloadInstant error:", e);
    return serverError(res, e);
  }
}

/**
 * UPDATE BRIEF (Buyer untuk custom order)
 * PATCH /api/orders/items/:itemId/brief
 */
export async function updateBrief(req, res) {
  try {
    const userId = req.user.id;
    const { itemId } = req.params;
    const { brief } = req.body || {};

    if (!brief || brief.trim().length === 0) {
      return badRequest(res, "Brief cannot be empty");
    }

    // Fetch item
    const { data: item, error } = await supabase.from("order_items").select("*, orders!inner(buyer_id, status)").eq("id", itemId).single();

    if (error || !item) {
      return notFound(res, "Order item not found");
    }

    // Verify ownership
    if (item.orders.buyer_id !== userId) {
      return forbidden(res, "Not your order");
    }

    // Verify custom delivery
    if (item.delivery !== "custom") {
      return badRequest(res, "This is not a custom order item");
    }

    // Update brief
    const { error: updateErr } = await supabase
      .from("order_items")
      .update({
        brief,
        custom_status: "in_progress",
      })
      .eq("id", itemId);

    if (updateErr) {
      return serverError(res, updateErr);
    }

    // Update order status to IN_PROGRESS if it was REQUIRES_BRIEF
    if (item.orders.status === "REQUIRES_BRIEF") {
      await supabase.from("orders").update({ status: "IN_PROGRESS" }).eq("id", item.order_id);
    }

    console.log(`✅ Brief updated for item ${itemId}`);

    return ok(res, { message: "Brief updated successfully" });
  } catch (e) {
    console.error("💥 updateBrief error:", e);
    return serverError(res, e);
  }
}

// Deprecated - no longer used with dual mode
export async function approveMilestone(req, res) {
  return badRequest(res, "Milestone approval moved to custom order flow");
}

/**
 * GET SELLER ORDER ITEMS
 * GET /api/orders/seller/items
 *
 * Untuk seller: ambil semua order items dari produk milik seller
 */
export async function getSellerOrderItems(req, res) {
  try {
    const sellerId = req.user.id;

    console.log(`📦 Fetching order items for seller: ${sellerId}`);
    console.log(`🔍 User object:`, req.user);

    // First, check if seller has any products
    const { data: sellerProducts, error: prodError } = await supabase.from("products").select("id, title, seller_id").eq("seller_id", sellerId);

    if (prodError) {
      console.error("❌ Failed to fetch seller products:", prodError);
      return serverError(res, prodError);
    }

    console.log(
      `📦 Seller has ${sellerProducts?.length || 0} products:`,
      sellerProducts?.map((p) => ({ id: p.id, title: p.title }))
    );

    // Get all order items for seller's products (including PENDING_PAYMENT)
    // Seller needs to see all incoming orders, not just paid ones
    // NOTE: Using LEFT JOIN instead of INNER to avoid RLS issues
    const { data: items, error } = await supabase
      .from("order_items")
      .select(
        `
        *,
        product:products(id, title, delivery, seller_id),
        order:orders(id, buyer_id, status, created_at, grand_total)
      `
      )
      .eq("products.seller_id", sellerId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("❌ Failed to fetch seller order items:", error);
      console.error("❌ Error details:", JSON.stringify(error, null, 2));

      // Try alternative query without filter
      console.log("🔄 Trying alternative query...");
      const { data: allItems, error: allError } = await supabase
        .from("order_items")
        .select(
          `
          *,
          product:products(id, title, delivery, seller_id),
          order:orders(id, buyer_id, status, created_at, grand_total)
        `
        )
        .order("created_at", { ascending: false });

      if (allError) {
        console.error("❌ Alternative query also failed:", allError);
        return serverError(res, error);
      }

      // Filter in memory
      const filteredItems = allItems.filter((item) => item.product?.seller_id === sellerId);
      console.log(`✅ Alternative query succeeded - Found ${filteredItems.length} items after filtering`);

      return ok(res, {
        items: filteredItems || [],
        count: filteredItems?.length || 0,
      });
    }

    console.log(`✅ Found ${items?.length || 0} order items for seller`);
    if (items && items.length > 0) {
      console.log(
        `📋 Order items preview:`,
        items.slice(0, 3).map((i) => ({ id: i.id, product: i.product?.title, order_status: i.order?.status, order_id: i.order_id }))
      );
    } else {
      console.log(`⚠️ No order items found. Possible reasons:`);
      console.log(`   1. No one has ordered seller's products yet`);
      console.log(`   2. Product seller_id doesn't match user ID: ${sellerId}`);
      console.log(`   3. RLS policy blocking query`);
    }

    return ok(res, {
      items: items || [],
      count: items?.length || 0,
    });
  } catch (e) {
    console.error("💥 getSellerOrderItems error:", e);
    return serverError(res, e);
  }
}

/**
 * START CUSTOM ORDER WORK
 * POST /api/orders/:orderId/items/:itemId/start
 *
 * Seller mulai mengerjakan custom order
 */
export async function startCustomWork(req, res) {
  try {
    const { orderId, itemId } = req.params;
    const sellerId = req.user.id;

    console.log(`🚀 Starting work on item ${itemId} by seller ${sellerId}`);

    // Verify seller owns the product
    const { data: item, error: fetchErr } = await supabase
      .from("order_items")
      .select(
        `
        *,
        product:products!inner(id, seller_id)
      `
      )
      .eq("id", itemId)
      .eq("order_id", orderId)
      .single();

    if (fetchErr || !item) {
      return notFound(res, "Order item not found");
    }

    if (item.product.seller_id !== sellerId) {
      return forbidden(res, "You don't own this product");
    }

    if (item.delivery !== "custom") {
      return badRequest(res, "This is not a custom order");
    }

    // Update status to in_progress
    const { error: updateErr } = await supabase
      .from("order_items")
      .update({
        custom_status: "in_progress",
      })
      .eq("id", itemId);

    if (updateErr) {
      return serverError(res, updateErr);
    }

    // Update order status if needed
    await supabase.from("orders").update({ status: "IN_PROGRESS" }).eq("id", orderId).in("status", ["PAID", "REQUIRES_BRIEF"]);

    console.log(`✅ Work started on item ${itemId}`);

    return ok(res, { message: "Work started successfully" });
  } catch (e) {
    console.error("💥 startCustomWork error:", e);
    return serverError(res, e);
  }
}

/**
 * UPLOAD DELIVERABLE
 * POST /api/orders/:orderId/items/:itemId/deliverable
 * Body: FormData with file + note
 *
 * Seller upload hasil custom order
 */
export async function uploadDeliverable(req, res) {
  try {
    const { orderId, itemId } = req.params;
    const sellerId = req.user.id;

    console.log(`📤 Uploading deliverable for item ${itemId}`);

    // Check if file exists in request
    if (!req.file && !req.body.file_path) {
      return badRequest(res, "No file uploaded");
    }

    const note = req.body.note || "";

    // Verify seller owns the product
    const { data: item, error: fetchErr } = await supabase
      .from("order_items")
      .select(
        `
        *,
        product:products!inner(id, seller_id)
      `
      )
      .eq("id", itemId)
      .eq("order_id", orderId)
      .single();

    if (fetchErr || !item) {
      return notFound(res, "Order item not found");
    }

    if (item.product.seller_id !== sellerId) {
      return forbidden(res, "You don't own this product");
    }

    let file_path, file_name;

    // If file uploaded via multer
    if (req.file) {
      file_name = req.file.originalname;
      const fileExt = file_name.split(".").pop();
      const fileName = `${itemId}_${Date.now()}.${fileExt}`;

      // Upload to Supabase Storage
      const { data: uploadData, error: uploadErr } = await supabase.storage.from("deliverables").upload(fileName, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false,
      });

      if (uploadErr) {
        console.error("❌ Upload error:", uploadErr);
        return serverError(res, "Failed to upload file to storage");
      }

      file_path = uploadData.path;
      console.log(`✅ File uploaded to storage: ${file_path}`);
    } else {
      // Fallback: file_path provided in body (for testing)
      file_path = req.body.file_path;
      file_name = req.body.file_name || "deliverable";
    }

    // Create deliverable record
    const { data: deliverable, error: insertErr } = await supabase
      .from("deliverables")
      .insert({
        order_item_id: itemId,
        file_path,
        file_name,
        note,
      })
      .select()
      .single();

    if (insertErr) {
      console.error("❌ Insert deliverable error:", insertErr);
      return serverError(res, insertErr);
    }

    // Update order item status to delivered
    await supabase
      .from("order_items")
      .update({
        custom_status: "delivered",
      })
      .eq("id", itemId);

    // Update order status to DELIVERED
    await supabase.from("orders").update({ status: "DELIVERED" }).eq("id", orderId);

    console.log(`✅ Deliverable uploaded for item ${itemId}`);

    return created(res, {
      message: "Deliverable uploaded successfully",
      deliverable,
    });
  } catch (e) {
    console.error("💥 uploadDeliverable error:", e);
    return serverError(res, e);
  }
}

/**
 * DOWNLOAD DELIVERABLE (Buyer)
 * GET /api/orders/:orderId/items/:itemId/deliverable
 *
 * Buyer download hasil custom order dari seller
 */
export async function downloadDeliverable(req, res) {
  try {
    const { orderId, itemId } = req.params;
    const buyerId = req.user.id;

    console.log(`📥 Buyer ${buyerId} downloading deliverable for order ${orderId}, item ${itemId}`);

    // First, check if the item exists at all
    const { data: itemCheck, error: checkErr } = await supabase.from("order_items").select("*").eq("id", itemId).single();

    console.log("🔍 Item check:", itemCheck ? "Found" : "Not found", checkErr);

    // Verify buyer owns the order and get deliverable
    const { data: item, error: fetchErr } = await supabase
      .from("order_items")
      .select(
        `
        *,
        order:orders!inner(id, buyer_id, status),
        deliverables(id, file_path, file_name, file_size, note, created_at)
      `
      )
      .eq("id", itemId)
      .eq("order_id", orderId)
      .single();

    console.log("📦 Query result:", { item: !!item, error: fetchErr });

    if (fetchErr || !item) {
      console.error("❌ Fetch error:", fetchErr);
      return notFound(res, "Order item not found");
    }

    console.log("👤 Buyer check:", { orderBuyer: item.order.buyer_id, requestBuyer: buyerId, match: item.order.buyer_id === buyerId });

    if (item.order.buyer_id !== buyerId) {
      return forbidden(res, "You don't own this order");
    }

    // Check if deliverable exists
    if (!item.deliverables || item.deliverables.length === 0) {
      console.log("⚠️ No deliverables found for item");
      return notFound(res, "Deliverable not available yet");
    }

    const deliverable = item.deliverables[0];
    console.log("📁 Deliverable found:", deliverable.file_name);

    // Generate signed URL for download (valid 1 hour)
    const { data: signedUrlData, error: urlErr } = await supabase.storage.from("deliverables").createSignedUrl(deliverable.file_path, 60 * 60); // 1 hour

    if (urlErr || !signedUrlData) {
      console.error("❌ Failed to create signed URL:", urlErr);
      return serverError(res, "Failed to generate download link");
    }

    console.log(`✅ Signed URL created for deliverable ${deliverable.id}`);

    return ok(res, {
      deliverable: {
        id: deliverable.id,
        file_name: deliverable.file_name,
        file_size: deliverable.file_size,
        note: deliverable.note,
        uploaded_at: deliverable.created_at,
        download_url: signedUrlData.signedUrl,
      },
    });
  } catch (e) {
    console.error("💥 downloadDeliverable error:", e);
    return serverError(res, e);
  }
}
