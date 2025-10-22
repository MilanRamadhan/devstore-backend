// src/controllers/productController.js
import { supabase } from "../config/supabaseClient.js";
import { ok, created, badRequest, notFound, serverError, forbidden } from "../utils/response.js";

// helper slug sederhana
const slugify = (str) =>
  String(str || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // buang accent
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-") // non-alnum -> -
    .replace(/^-+|-+$/g, ""); // trim -

async function makeUniqueSlug(base, supabase) {
  let slug = slugify(base) || crypto.randomUUID().slice(0, 8);

  // cek yang mirip: slug, slug-2, slug-3, ...
  const { data, error } = await supabase.from("products").select("slug").ilike("slug", `${slug}%`);

  if (error) throw error;
  if (!data || data.length === 0) return slug;

  // ambil suffix terbesar lalu +1
  const taken = new Set(data.map((d) => d.slug));
  if (!taken.has(slug)) return slug;

  let n = 2;
  while (taken.has(`${slug}-${n}`)) n++;
  return `${slug}-${n}`;
}

/* ========= EXISTING: katalog publik ========= */
export async function listProducts(req, res) {
  try {
    const { q, stack, sort = "new" } = req.query;
    let query = supabase.from("products").select("*").eq("published", true);

    if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
    if (stack) {
      const arr = stack
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (arr.length) query = query.contains("stack", arr); // Postgres array
    }

    if (sort === "price-asc") query = query.order("base_price", { ascending: true });
    else if (sort === "price-desc") query = query.order("base_price", { ascending: false });
    else if (sort === "rating-desc") query = query.order("rating_avg", { ascending: false });
    else query = query.order("created_at", { ascending: false });

    const { data, error } = await query;
    if (error) return badRequest(res, error.message);

    // (opsional) tarik addons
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

/* ========= EXISTING: detail publik ========= */
export async function productDetail(req, res) {
  try {
    const { slug } = req.params;
    const { data: product, error } = await supabase.from("products").select("*").eq("slug", slug).single();

    if (error || !product) return notFound(res, "Product not found");
    if (!product.published && product.seller_id !== req.user?.id) {
      // kalau belum publish, hanya seller/owner yg boleh lihat
      return forbidden(res);
    }

    const [{ data: addons }, { data: logs }] = await Promise.all([
      supabase.from("product_addons").select("*").eq("product_id", product.id).order("position"),
      supabase.from("product_changelogs").select("*").eq("product_id", product.id).order("released_at", { ascending: false }),
    ]);

    return ok(res, { ...product, addons: addons || [], changelog: logs || [] });
  } catch (e) {
    return serverError(res, e);
  }
}

/* ========= NEW: seller create product ========= */
export async function createProduct(req, res) {
  try {
    const userId = req.user.id;

    // 🔒 VALIDASI: Cek apakah user adalah seller
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", userId).single();

    if (profileError) {
      console.error("❌ Failed to fetch profile:", profileError);
      return serverError(res, profileError);
    }

    if (profile?.role !== "seller") {
      console.log("⛔ Non-seller tried to create product:", userId);
      return badRequest(res, "Akun belum seller. Silakan daftar sebagai seller terlebih dahulu.");
    }

    let {
      title,
      description,
      base_price,
      stack,
      features,
      published,
      cover_url,
      // DUAL DELIVERY MODE fields
      delivery = "instant",
      asset_path,
      license,
      requires_brief,
      custom_eta_days,
    } = req.body || {};

    if (!title || !base_price) {
      return badRequest(res, "title dan base_price wajib diisi");
    }

    // Validasi delivery mode
    if (!["instant", "custom"].includes(delivery)) {
      return badRequest(res, "delivery must be 'instant' or 'custom'");
    }

    // Validasi instant product - asset_path optional (bisa diupload nanti)
    // if (delivery === "instant" && !asset_path) {
    //   return badRequest(res, "Instant products require asset_path");
    // }

    // Validasi custom product - custom_eta_days optional, default 7
    if (delivery === "custom" && custom_eta_days) {
      custom_eta_days = parseInt(custom_eta_days);
      if (isNaN(custom_eta_days) || custom_eta_days < 1) {
        return badRequest(res, "custom_eta_days must be a positive number");
      }
    } else if (delivery === "custom") {
      custom_eta_days = 7; // default 7 days
    }

    // toleransi kalau user kirim string
    const toArr = (v) =>
      Array.isArray(v)
        ? v
        : typeof v === "string"
        ? v
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    stack = toArr(stack);
    features = toArr(features);

    // generate slug unik berdasar title
    const slug = await makeUniqueSlug(title, supabase);

    console.log("✅ Seller creating product:", { userId, title, slug, delivery });

    const { data, error } = await supabase
      .from("products")
      .insert([
        {
          seller_id: userId,
          title,
          slug, // ⬅️ penting
          description,
          base_price,
          stack,
          features,
          published: !!published,
          cover_url: cover_url || null,
          // DUAL DELIVERY MODE
          delivery,
          asset_path: delivery === "instant" ? asset_path : null,
          license: delivery === "instant" ? license : null,
          requires_brief: delivery === "custom" ? requires_brief !== false : false,
          custom_eta_days: delivery === "custom" ? custom_eta_days : null,
        },
      ])
      .select()
      .single();

    if (error) throw error;

    console.log("🎉 Product created:", data.id);
    return created(res, data);
  } catch (e) {
    console.error("[createProduct]", e);
    return serverError(res, e);
  }
}

/* ========= NEW: seller list own products (draft + published) ========= */
export async function myProducts(req, res) {
  try {
    const sellerId = req.user.id;
    console.log("[myProducts] sellerId:", sellerId);

    const { data, error } = await supabase.from("products").select("*").eq("seller_id", sellerId).order("created_at", { ascending: false });

    if (error) {
      console.error("[myProducts] query error:", error);
      return badRequest(res, error.message);
    }
    return ok(res, data || []);
  } catch (e) {
    console.error("[myProducts] fail:", e);
    return serverError(res, e);
  }
}

/* ========= NEW: update product (owner only via RLS) ========= */
export async function updateProduct(req, res) {
  try {
    const sellerId = req.user.id;
    const { id } = req.params;
    const patch = req.body || {};
    // hindari update kolom sensitif
    delete patch.seller_id;
    delete patch.id;

    // optional reslug saat ganti title
    if (patch.title) {
      const baseSlug = slugify(patch.title);
      let slug = baseSlug;
      for (let i = 1; i < 10; i++) {
        const { data: exists } = await supabase.from("products").select("id").eq("slug", slug).neq("id", id).maybeSingle();
        if (!exists) break;
        slug = `${baseSlug}-${i + 1}`;
      }
      patch.slug = slug;
    }

    const { data, error } = await supabase
      .from("products")
      .update(patch)
      .eq("id", id)
      .eq("seller_id", sellerId) // safety di app, RLS juga menahan
      .select()
      .single();

    if (error) return badRequest(res, error.message);
    if (!data) return notFound(res, "Product not found");

    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

/* ========= NEW: publish/unpublish ========= */
export async function setPublish(req, res) {
  try {
    const sellerId = req.user.id;
    const { id } = req.params;
    const { published } = req.body || {};
    if (typeof published !== "boolean") return badRequest(res, "published boolean required");

    const { data, error } = await supabase.from("products").update({ published }).eq("id", id).eq("seller_id", sellerId).select().single();

    if (error) return badRequest(res, error.message);
    if (!data) return notFound(res, "Product not found");

    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

/* ========= EXISTING (opsional): addReview tetap sama ========= */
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

export async function getProductById(req, res) {
  try {
    const { id } = req.params;
    const { data, error } = await supabase.from("products").select("*, profiles(display_name, email)").eq("id", id).single();

    if (error) throw error;
    return ok(res, data);
  } catch (e) {
    console.error("[getProductById]", e);
    return serverError(res, e);
  }
}

export async function updateMyProduct(req, res) {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const updates = req.body;

    const { data, error } = await supabase.from("products").update(updates).eq("id", id).eq("seller_id", userId).select().single();

    if (error) throw error;
    return ok(res, data);
  } catch (e) {
    console.error("[updateMyProduct]", e);
    return serverError(res, e);
  }
}

// --- di atas sudah ada import supabase & helpers ---
export async function addAddon(req, res) {
  try {
    const sellerId = req.user.id; // dari auth middleware (Bearer token)
    const productId = req.params.id;
    const { name, price, description } = req.body || {};

    if (!name || price == null) {
      return badRequest(res, "name & price required");
    }

    // validasi: produk milik seller ini?
    const { data: prod, error: perr } = await supabase.from("products").select("id, seller_id").eq("id", productId).single();

    if (perr) return serverError(res, perr);
    if (!prod || prod.seller_id !== sellerId) {
      return badRequest(res, "product not found / not yours");
    }

    // ✅ INSTANT DELIVERY: Tidak perlu eta_days atau sla_days
    const { data, error } = await supabase
      .from("product_addons")
      .insert([{ product_id: productId, name, price, description: description || null }])
      .select()
      .single();

    if (error) return serverError(res, error);
    return created(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function listAddonsBySlug(req, res) {
  try {
    const { slug } = req.params;
    const { data: prod, error: perr } = await supabase.from("products").select("id, published").eq("slug", slug).single();
    if (perr) return serverError(res, perr);
    if (!prod || !prod.published) return notFound(res, "product not found");

    const { data, error } = await supabase.from("product_addons").select("*").eq("product_id", prod.id).order("price", { ascending: true });

    if (error) return serverError(res, error);
    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function getPublicProductBySlug(req, res) {
  try {
    const { slug } = req.params;
    const { data: product, error } = await supabase.from("products").select(`*, product_addons(*)`).eq("slug", slug).eq("published", true).single();

    if (error) return serverError(res, error);
    if (!product) return notFound(res, "Produk nggak ketemu / belum dipublish");
    return ok(res, product);
  } catch (e) {
    return serverError(res, e);
  }
}

// ——— SELLER: GET /api/products/mine/:id/addons
export async function listMyAddons(req, res) {
  try {
    const userId = req.user.id;
    const { id: productId } = req.params;

    // pastikan produk milik seller
    const { data: p, error: e1 } = await supabase.from("products").select("id,seller_id").eq("id", productId).single();
    if (e1) return serverError(res, e1);
    if (!p || p.seller_id !== userId) return badRequest(res, "Bukan pemilik produk");

    const { data, error } = await supabase.from("product_addons").select("*").eq("product_id", productId).order("position", { ascending: true });

    if (error) return serverError(res, error);
    return ok(res, data ?? []);
  } catch (e) {
    return serverError(res, e);
  }
}

// ——— SELLER: PATCH /api/products/mine/:id/addons/:addonId
export async function updateMyAddon(req, res) {
  try {
    const userId = req.user.id;
    const { id: productId, addonId } = req.params;

    // sanitize payload - ✅ INSTANT DELIVERY: Remove eta_days & sla_days
    const payload = {};
    const { name, price, description, position } = req.body || {};
    if (name !== undefined) payload.name = name;
    if (price !== undefined) payload.price = Number(price);
    if (description !== undefined) payload.description = description;
    if (position !== undefined) payload.position = Number(position);

    // cek kepemilikan produk
    const { data: prod, error: eProd } = await supabase.from("products").select("id,seller_id").eq("id", productId).maybeSingle();
    if (eProd) return serverError(res, eProd);
    if (!prod || prod.seller_id !== userId) return badRequest(res, "Bukan pemilik produk.");

    // UPDATE add-on terkait
    const { data: addon, error: eUpd } = await supabase.from("product_addons").update(payload).eq("id", addonId).eq("product_id", productId).select("*").maybeSingle();

    if (eUpd) {
      console.error("[updateMyAddon] supabase error:", eUpd);
      return badRequest(res, eUpd.message || "Gagal update add-on");
    }
    if (!addon) return badRequest(res, "Add-on tidak ditemukan untuk produk ini.");

    return ok(res, addon);
  } catch (e) {
    console.error("[updateMyAddon] fail:", e);
    return serverError(res, e);
  }
}

// ——— SELLER: DELETE /api/products/mine/:id/addons/:addonId
export async function deleteMyAddon(req, res) {
  try {
    const userId = req.user.id;
    const { id: productId, addonId } = req.params;

    const { data: p, error: e1 } = await supabase.from("products").select("id,seller_id").eq("id", productId).single();
    if (e1) return serverError(res, e1);
    if (!p || p.seller_id !== userId) return badRequest(res, "Bukan pemilik produk");

    const { error } = await supabase.from("product_addons").delete().eq("id", addonId).eq("product_id", productId);

    if (error) return serverError(res, error);
    return ok(res, { deleted: addonId });
  } catch (e) {
    return serverError(res, e);
  }
}
