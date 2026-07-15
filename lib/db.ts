import { createClient } from "@supabase/supabase-js";
import { INITIAL_ARTICLES } from "../src/mockData";

export function getSupabaseClient() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || "";
  if (supabaseUrl && supabaseServiceRoleKey) {
    return createClient(supabaseUrl, supabaseServiceRoleKey);
  }
  return null;
}

function safeJsonParse(val: any, fallback: any = null) {
  if (val === undefined || val === null) return fallback;
  if (typeof val !== "string") return val;
  try {
    return JSON.parse(val);
  } catch (e) {
    console.warn("Backend safeJsonParse failed, returning fallback:", val, e);
    return fallback;
  }
}

export async function fetchArticles() {
  const supabaseClient = getSupabaseClient();
  if (supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from("articles")
        .select("*")
        .order("date", { ascending: false });
      
      if (!error && data && data.length > 0) {
        return data.map((item: any) => ({
          ...item,
          galleryImages: safeJsonParse(item.galleryImages, []),
          tags: safeJsonParse(item.tags, []),
          bodyJson: safeJsonParse(item.bodyJson, null),
          gpsCoords: safeJsonParse(item.gpsCoords, null),
          seo: safeJsonParse(item.seo, null),
        }));
      }
    } catch (err) {
      console.error("Error fetching articles inside lib/db.ts:", err);
    }
  }
  return INITIAL_ARTICLES;
}
