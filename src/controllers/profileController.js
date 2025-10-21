// src/controllers/profileController.js
import { supabase } from "../config/supabaseClient.js";
import { ok, badRequest, serverError } from "../utils/response.js";

export async function getMyProfile(req, res) {
  try {
    const { data } = await supabase.from("profiles").select("*").eq("id", req.user.id).single();
    return ok(res, data || null);
  } catch (e) {
    return serverError(res, e);
  }
}

export async function updateMyProfile(req, res) {
  try {
    const { display_name, bio, website } = req.body || {};
    const patch = { display_name, bio, website };

    // buang undefined
    Object.keys(patch).forEach((k) => patch[k] === undefined && delete patch[k]);

    const { error } = await supabase.from("profiles").update(patch).eq("id", req.user.id);
    if (error) return badRequest(res, error.message);

    const { data } = await supabase.from("profiles").select("*").eq("id", req.user.id).single();
    return ok(res, data);
  } catch (e) {
    return serverError(res, e);
  }
}
