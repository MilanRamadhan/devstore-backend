// src/controllers/orderController.js
import { supabase } from "../config/supabaseClient.js";
import { ok, created, badRequest, serverError, notFound, forbidden } from "../utils/response.js";

export async function checkout(req, res) {
  try {
    const user = req.user;
    const { items, totals, etaDays } = req.body || {};
    if (!Array.isArray(items) || !totals) return badRequest(res, "Invalid payload");

    // 1) create order
    const { data: order, error: e1 } = await supabase
      .from("orders")
      .insert({
        buyer_id: user.id,
        subtotal: totals.subtotal,
        platform_fee: totals.platformFee,
        tax: totals.tax,
        grand_total: totals.grandTotal,
        eta_days: etaDays || 0,
        status: "pending",
      })
      .select()
      .single();
    if (e1) return badRequest(res, e1.message);

    // 2) items
    const itemsPayload = items.map((it) => ({
      order_id: order.id,
      product_id: it.product_id,
      quantity: it.quantity ?? 1,
      unit_price: it.unit_price,
      total: it.total, // kirim dari FE atau hitung ulang di sini kalau mau strict
    }));
    const { data: insertedItems, error: e2 } = await supabase.from("order_items").insert(itemsPayload).select();
    if (e2) return badRequest(res, e2.message);

    // 3) addons
    const addonPayload = [];
    insertedItems.forEach((row, idx) => {
      const src = items[idx];
      (src.addons || []).forEach((a) => addonPayload.push({ order_item_id: row.id, addon_id: a.addon_id, price: a.price }));
    });
    if (addonPayload.length) {
      const { error: e3 } = await supabase.from("order_item_addons").insert(addonPayload);
      if (e3) return badRequest(res, e3.message);
    }

    // 4) milestones dummy
    const part = Math.round(order.grand_total / 2);
    await supabase.from("order_milestones").insert([
      { order_id: order.id, title: "Kickoff & Setup", amount: part, status: "pending" },
      { order_id: order.id, title: "Final Delivery", amount: order.grand_total - part, status: "pending" },
    ]);

    return created(res, { order_id: order.id });
  } catch (e) {
    return serverError(res, e);
  }
}

export async function myOrders(req, res) {
  try {
    const buyer = req.user.id;
    const { data, error } = await supabase.from("orders").select("*, order_items(*, order_item_addons(*)), order_milestones(*)").eq("buyer_id", buyer).order("created_at", { ascending: false });
    if (error) return badRequest(res, error.message);
    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function orderDetail(req, res) {
  try {
    const buyer = req.user.id;
    const { id } = req.params;
    const { data, error } = await supabase.from("orders").select("*, order_items(*, order_item_addons(*)), order_milestones(*)").eq("id", id).single();
    if (error || !data) return notFound(res, "Order not found");
    if (data.buyer_id !== buyer) return forbidden(res);

    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function approveMilestone(req, res) {
  try {
    const buyer = req.user.id;
    const { milestone_id } = req.body || {};
    if (!milestone_id) return badRequest(res, "milestone_id required");

    // cek kepemilikan
    const { data: ms } = await supabase.from("order_milestones").select("*, orders!inner(id,buyer_id)").eq("id", milestone_id).single();
    if (!ms) return notFound(res, "Milestone not found");
    if (ms.orders.buyer_id !== buyer) return forbidden(res);

    const { error } = await supabase.from("order_milestones").update({ status: "approved" }).eq("id", milestone_id);
    if (error) return badRequest(res, error.message);

    return ok(res, { message: "Milestone approved" });
  } catch (e) {
    return serverError(res, e);
  }
}
