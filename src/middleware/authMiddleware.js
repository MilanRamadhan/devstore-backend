// src/middleware/authMiddleware.js
import { supabase } from "../config/supabaseClient.js";
import { unauthorized } from "../utils/response.js";

/**
 * Expect header: Authorization: Bearer <access_token>
 * Token ini adalah Supabase access token (mis. hasil signIn).
 */
export async function requireAuth(req, res, next) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;

  if (!token) return unauthorized(res, "Missing bearer token");

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return unauthorized(res, "Invalid token");

  req.user = data.user; // { id, email, ... }
  next();
}
