// src/controllers/productController.js
import { supabase } from "../config/supabaseClient.js";
import { ok, badRequest, notFound, serverError } from "../utils/response.js";

export async function listProducts(req, res) {
  try {
    const { q, stack, sort = "new" } = req.query;
    let query = supabase.from("products").select("*").eq("published", true);

    if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
    if (stack) {
      // stack comma-separated
      const arr = stack
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (arr.length) query = query.contains("stack", arr); // Postgres array contains
    }

    if (sort === "price-asc") query = query.order("base_price", { ascending: true });
    else if (sort === "price-desc") query = query.order("base_price", { ascending: false });
    else if (sort === "rating-desc") query = query.order("rating_avg", { ascending: false });
    else query = query.order("created_at", { ascending: false });

    const { data, error } = await query;
    if (error) return badRequest(res, error.message);

    // Ambil addons sekaligus
    const ids = data.map((p) => p.id);
    let addons = [];
    if (ids.length) {
      const { data: a } = await supabase.from("product_addons").select("*").in("product_id", ids).order("position");
      addons = a || [];
    }
    const grouped = addons.reduce((acc, a) => {
      (acc[a.product_id] ||= []).push(a);
      return acc;
    }, {});
    const rows = data.map((p) => ({ ...p, addons: grouped[p.id] || [] }));

    return ok(res, rows);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function productDetail(req, res) {
  try {
    const { slug } = req.params;
    const { data: product, error } = await supabase.from("products").select("*").eq("slug", slug).eq("published", true).single();
    if (error || !product) return notFound(res, "Product not found");

    const [{ data: addons }, { data: logs }] = await Promise.all([
      supabase.from("product_addons").select("*").eq("product_id", product.id).order("position"),
      supabase.from("product_changelogs").select("*").eq("product_id", product.id).order("released_at", { ascending: false }),
    ]);

    return ok(res, { ...product, addons: addons || [], changelog: logs || [] });
  } catch (e) {
    return serverError(res, e);
  }
}

export async function addReview(req, res) {
  try {
    const { product_id, rating, comment } = req.body || {};
    if (!product_id || !rating) return badRequest(res, "product_id & rating required");

    const userId = req.user.id;
    const { error } = await supabase.from("product_reviews").insert({
      product_id,
      user_id: userId,
      rating,
      comment: comment || null,
    });
    if (error) return badRequest(res, error.message);
    return ok(res, { message: "Review submitted" });
  } catch (e) {
    return serverError(res, e);
  }
}
