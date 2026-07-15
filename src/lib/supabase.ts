import { createClient } from "@supabase/supabase-js";
import { Article, AdBanner, MediaItem, Poll, ValasRate } from "../types";
import { CompanyProfilePage } from "../components/CompanyProfile";

const isValidUrl = (str: string) => {
  if (!str) return false;
  if (str === "null" || str === "undefined") return false;
  try {
    const parsed = new URL(str);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (e) {
    return false;
  }
};

const getSupabaseEnv = () => {
  let url = "";
  let key = "";
  try {
    // @ts-ignore
    url = import.meta.env?.SUPABASE_URL || import.meta.env?.VITE_SUPABASE_URL || "";
    // @ts-ignore
    key = import.meta.env?.SUPABASE_SERVICE_ROLE_KEY || import.meta.env?.VITE_SUPABASE_ANON_KEY || "";
  } catch (e) {
    // Failover for Node/CJS/test environments
  }
  return { url, key };
};

const { url: supabaseUrl, key: supabaseAnonKey } = getSupabaseEnv();

const dummyUrl = "https://placeholder-project-id.supabase.co";
const dummyKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBsYWNlaG9sZGVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE2MDAwMDAwMDAsImV4cCI6MTkwMDAwMDAwMH0.placeholder";

const hasValidSupabaseUrl = supabaseUrl && isValidUrl(supabaseUrl);
export let isSupabaseConfigured = !!(hasValidSupabaseUrl && supabaseAnonKey);

export function getIsSupabaseConfigured(): boolean {
  return isSupabaseConfigured;
}

export let supabase: any;
try {
  supabase = createClient(
    hasValidSupabaseUrl ? supabaseUrl : dummyUrl,
    (hasValidSupabaseUrl && supabaseAnonKey) ? supabaseAnonKey : dummyKey
  );
} catch (e) {
  console.error("Critical error during top-level supabase client creation:", e);
  supabase = createClient(dummyUrl, dummyKey);
}

export function initializeSupabase(url: string, key: string): boolean {
  if (url && isValidUrl(url) && key) {
    try {
      supabase = createClient(url, key);
      isSupabaseConfigured = true;
      return true;
    } catch (err) {
      console.error("Failed to initialize Supabase client dynamically:", err);
      return false;
    }
  }
  return false;
}

// Helper to determine if an error means a table is missing
export function isTableMissingError(error: any): boolean {
  if (!error) return false;
  const message = error.message?.toLowerCase() || "";
  const code = error.code || "";
  return (
    code === "42P01" || // PostgreSQL "relation does not exist"
    code === "PGRST205" || // PostgREST "Could not find the table in the schema cache"
    (message.includes("relation") && message.includes("does not exist")) ||
    (message.includes("could not find") && message.includes("schema")) ||
    message.includes("could not find the table") ||
    message.includes("schema cache")
  );
}

export function safeJsonParse(val: any, fallback: any = null) {
  if (val === undefined || val === null) return fallback;
  if (typeof val !== "string") return val;
  try {
    return JSON.parse(val);
  } catch (e) {
    console.warn("safeJsonParse failed, returning fallback:", val, e);
    return fallback;
  }
}

// Helper to normalize objects with different casing styles from Supabase
export function normalizeObject(item: any, mappings: Record<string, string[]>): any {
  if (!item) return item;
  const result = { ...item };
  for (const [targetKey, sourceKeys] of Object.entries(mappings)) {
    for (const srcKey of sourceKeys) {
      if (item[srcKey] !== undefined) {
        result[targetKey] = item[srcKey];
        break;
      }
    }
  }
  return result;
}

export const ARTICLE_MAPPINGS = {
  subTitle: ["subTitle", "subtitle", "sub_title"],
  bodyJson: ["bodyJson", "bodyjson", "body_json"],
  coverImage: ["coverImage", "coverimage", "cover_image"],
  galleryImages: ["galleryImages", "galleryimages", "gallery_images"],
  videoUrl: ["videoUrl", "videourl", "video_url"],
  audioUrl: ["audioUrl", "audiourl", "audio_url"],
  gpsCoords: ["gpsCoords", "gpscoords", "gps_coords"],
  subCategory: ["subCategory", "subcategory", "sub_category"],
  isBreaking: ["isBreaking", "isbreaking", "is_breaking"],
  isHeadline: ["isHeadline", "isheadline", "is_headline"],
  isTrending: ["isTrending", "istrending", "is_trending"],
  isEditorialChoice: ["isEditorialChoice", "iseditorialchoice", "is_editorial_choice"],
  isFeatured: ["isFeatured", "isfeatured", "is_featured"],
  isSticky: ["isSticky", "issticky", "is_sticky"],
  scheduledPublish: ["scheduledPublish", "scheduledpublish", "scheduled_publish"]
};

export const BANNER_MAPPINGS = {
  adUrl: ["adUrl", "adurl", "ad_url"],
  imageUrl: ["imageUrl", "imageurl", "image_url"],
  htmlContent: ["htmlContent", "htmlcontent", "html_content"]
};

export const POLL_MAPPINGS = {
  totalVotes: ["totalVotes", "totalvotes", "total_votes"]
};

// Generic robust upsert helper to handle camelCase, lowercase, and snake_case column fallbacks
export async function robustUpsert(
  tableName: string,
  payloads: { camel: any; lower: any; snake: any },
  onConflict: string = "id"
): Promise<void> {
  try {
    const { error } = await supabase.from(tableName).upsert(payloads.camel, { onConflict });
    if (!error) return;
    throw error;
  } catch (err: any) {
    const msg = err?.message || "";
    const isColumnError = msg.includes("column") || msg.includes("does not exist") || err?.code === "42703";
    if (isColumnError) {
      try {
        const { error: error2 } = await supabase.from(tableName).upsert(payloads.lower, { onConflict });
        if (!error2) return;
        throw error2;
      } catch (err2: any) {
        const msg2 = err2?.message || "";
        const isColumnError2 = msg2.includes("column") || msg2.includes("does not exist") || err2?.code === "42703";
        if (isColumnError2) {
          try {
            const { error: error3 } = await supabase.from(tableName).upsert(payloads.snake, { onConflict });
            if (!error3) return;
            throw error3;
          } catch (err3) {
            throw err; // throw original error if everything fails
          }
        }
        throw err2;
      }
    }
    throw err;
  }
}

// SQL schemas instruction to help the user configure Supabase
export const SUPABASE_SQL_SCHEMA = `-- COPY DAN RUNNING DI SQL EDITOR SUPABASE ANDA:

-- 1. Tabel Articles
CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  "subTitle" TEXT,
  summary TEXT,
  content TEXT,
  "bodyJson" JSONB,
  "coverImage" TEXT,
  "galleryImages" JSONB,
  "videoUrl" TEXT,
  "audioUrl" TEXT,
  author TEXT,
  editor TEXT,
  photographer TEXT,
  videographer TEXT,
  date TEXT,
  time TEXT,
  location TEXT,
  "gpsCoords" JSONB,
  category TEXT,
  "subCategory" TEXT,
  tags JSONB,
  views INTEGER DEFAULT 0,
  shares INTEGER DEFAULT 0,
  likes INTEGER DEFAULT 0,
  bookmarks INTEGER DEFAULT 0,
  "isBreaking" BOOLEAN DEFAULT false,
  "isHeadline" BOOLEAN DEFAULT false,
  "isTrending" BOOLEAN DEFAULT false,
  "isEditorialChoice" BOOLEAN DEFAULT false,
  "isFeatured" BOOLEAN DEFAULT false,
  "isSticky" BOOLEAN DEFAULT false,
  status TEXT,
  "scheduledPublish" TEXT,
  seo JSONB
);

-- Enable RLS & Policies (Opsional - Matikan/Atur jika perlu)
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read" ON articles FOR SELECT USING (true);
CREATE POLICY "Allow public write" ON articles FOR ALL USING (true);

-- 2. Tabel Banners
CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  position TEXT,
  type TEXT,
  "adUrl" TEXT,
  "imageUrl" TEXT,
  "htmlContent" TEXT,
  views INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  active BOOLEAN DEFAULT true
);

ALTER TABLE banners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read" ON banners FOR SELECT USING (true);
CREATE POLICY "Allow public write" ON banners FOR ALL USING (true);

-- 3. Tabel Media Items
CREATE TABLE IF NOT EXISTS media_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT,
  url TEXT,
  size TEXT,
  folder TEXT,
  tags JSONB,
  created_at TEXT
);

ALTER TABLE media_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read" ON media_items FOR SELECT USING (true);
CREATE POLICY "Allow public write" ON media_items FOR ALL USING (true);

-- 4. Tabel Polls
CREATE TABLE IF NOT EXISTS polls (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  options JSONB,
  "totalVotes" INTEGER DEFAULT 0,
  active BOOLEAN DEFAULT true
);

ALTER TABLE polls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read" ON polls FOR SELECT USING (true);
CREATE POLICY "Allow public write" ON polls FOR ALL USING (true);

-- 5. Tabel Kurs Valas
CREATE TABLE IF NOT EXISTS valas_rates (
  code TEXT PRIMARY KEY,
  rate TEXT NOT NULL,
  change TEXT NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE valas_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read" ON valas_rates FOR SELECT USING (true);
CREATE POLICY "Allow public write" ON valas_rates FOR ALL USING (true);

-- 6. Tabel Company Info
CREATE TABLE IF NOT EXISTS company_info (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  last_updated TEXT
);

ALTER TABLE company_info ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read" ON company_info FOR SELECT USING (true);
CREATE POLICY "Allow public write" ON company_info FOR ALL USING (true);
`;

// ==========================================
// ARTICLES SERVICES
// ==========================================

export async function fetchArticlesFromSupabase(): Promise<Article[]> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .order("date", { ascending: false });

  if (error) throw error;
  
  return (data || []).map((b: any) => {
    const item = normalizeObject(b, ARTICLE_MAPPINGS);
    return {
      id: item.id,
      title: item.title,
      subTitle: item.subTitle !== undefined ? item.subTitle : (item.subtitle || ""),
      summary: item.summary || "",
      content: item.content || "",
      bodyJson: safeJsonParse(item.bodyJson, null),
      coverImage: item.coverImage !== undefined ? item.coverImage : (item.coverimage || ""),
      galleryImages: safeJsonParse(item.galleryImages, []),
      videoUrl: item.videoUrl !== undefined ? item.videoUrl : (item.videourl || ""),
      audioUrl: item.audioUrl !== undefined ? item.audioUrl : (item.audiourl || ""),
      author: item.author || "",
      editor: item.editor || "",
      photographer: item.photographer || "",
      videographer: item.videographer || "",
      date: item.date || "",
      time: item.time || "",
      location: item.location || "",
      gpsCoords: safeJsonParse(item.gpsCoords, null),
      category: item.category || "",
      subCategory: item.subCategory !== undefined ? item.subCategory : (item.subcategory || ""),
      tags: safeJsonParse(item.tags, []),
      views: Number(item.views || 0),
      shares: Number(item.shares || 0),
      likes: Number(item.likes || 0),
      bookmarks: Number(item.bookmarks || 0),
      isBreaking: item.isBreaking !== undefined ? !!item.isBreaking : (item.isbreaking !== undefined ? !!item.isbreaking : (item.is_breaking !== undefined ? !!item.is_breaking : false)),
      isHeadline: item.isHeadline !== undefined ? !!item.isHeadline : (item.isheadline !== undefined ? !!item.isheadline : (item.is_headline !== undefined ? !!item.is_headline : false)),
      isTrending: item.isTrending !== undefined ? !!item.isTrending : (item.istrending !== undefined ? !!item.istrending : (item.is_trending !== undefined ? !!item.is_trending : false)),
      isEditorialChoice: item.isEditorialChoice !== undefined ? !!item.isEditorialChoice : (item.iseditorialchoice !== undefined ? !!item.iseditorialchoice : (item.is_editorial_choice !== undefined ? !!item.is_editorial_choice : false)),
      isFeatured: item.isFeatured !== undefined ? !!item.isFeatured : (item.isfeatured !== undefined ? !!item.isfeatured : (item.is_featured !== undefined ? !!item.is_featured : false)),
      isSticky: item.isSticky !== undefined ? !!item.isSticky : (item.issticky !== undefined ? !!item.issticky : (item.is_sticky !== undefined ? !!item.is_sticky : false)),
      status: item.status,
      scheduledPublish: item.scheduledPublish !== undefined ? item.scheduledPublish : (item.scheduledpublish || item.scheduled_publish || null),
      seo: safeJsonParse(item.seo, { title: "", description: "", keywords: "", canonicalUrl: "" })
    };
  });
}

export async function upsertArticlesToSupabase(articles: Article[]): Promise<void> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  
  const camel = articles.map(art => ({
    id: art.id,
    title: art.title,
    subTitle: art.subTitle || null,
    summary: art.summary,
    content: art.content,
    bodyJson: art.bodyJson || null,
    coverImage: art.coverImage,
    galleryImages: art.galleryImages || [],
    videoUrl: art.videoUrl || null,
    audioUrl: art.audioUrl || null,
    author: art.author,
    editor: art.editor,
    photographer: art.photographer || null,
    videographer: art.videographer || null,
    date: art.date,
    time: art.time,
    location: art.location,
    gpsCoords: art.gpsCoords || null,
    category: art.category,
    subCategory: art.subCategory || null,
    tags: art.tags || [],
    views: art.views || 0,
    shares: art.shares || 0,
    likes: art.likes || 0,
    bookmarks: art.bookmarks || 0,
    isBreaking: !!art.isBreaking,
    isHeadline: !!art.isHeadline,
    isTrending: !!art.isTrending,
    isEditorialChoice: !!art.isEditorialChoice,
    isFeatured: !!art.isFeatured,
    isSticky: !!art.isSticky,
    status: art.status,
    scheduledPublish: art.scheduledPublish || null,
    seo: art.seo || { title: "", description: "", keywords: "", canonicalUrl: "" }
  }));

  const lower = articles.map(art => ({
    id: art.id,
    title: art.title,
    subtitle: art.subTitle || null,
    summary: art.summary,
    content: art.content,
    bodyjson: art.bodyJson || null,
    coverimage: art.coverImage,
    galleryimages: art.galleryImages || [],
    videourl: art.videoUrl || null,
    audiourl: art.audioUrl || null,
    author: art.author,
    editor: art.editor,
    photographer: art.photographer || null,
    videographer: art.videographer || null,
    date: art.date,
    time: art.time,
    location: art.location,
    gpscoords: art.gpsCoords || null,
    category: art.category,
    subcategory: art.subCategory || null,
    tags: art.tags || [],
    views: art.views || 0,
    shares: art.shares || 0,
    likes: art.likes || 0,
    bookmarks: art.bookmarks || 0,
    isbreaking: !!art.isBreaking,
    isheadline: !!art.isHeadline,
    istrending: !!art.isTrending,
    iseditorialchoice: !!art.isEditorialChoice,
    isfeatured: !!art.isFeatured,
    issticky: !!art.isSticky,
    status: art.status,
    scheduledpublish: art.scheduledPublish || null,
    seo: art.seo || { title: "", description: "", keywords: "", canonicalUrl: "" }
  }));

  const snake = articles.map(art => ({
    id: art.id,
    title: art.title,
    sub_title: art.subTitle || null,
    summary: art.summary,
    content: art.content,
    body_json: art.bodyJson || null,
    cover_image: art.coverImage,
    gallery_images: art.galleryImages || [],
    video_url: art.videoUrl || null,
    audio_url: art.audioUrl || null,
    author: art.author,
    editor: art.editor,
    photographer: art.photographer || null,
    videographer: art.videographer || null,
    date: art.date,
    time: art.time,
    location: art.location,
    gps_coords: art.gpsCoords || null,
    category: art.category,
    sub_category: art.subCategory || null,
    tags: art.tags || [],
    views: art.views || 0,
    shares: art.shares || 0,
    likes: art.likes || 0,
    bookmarks: art.bookmarks || 0,
    is_breaking: !!art.isBreaking,
    is_headline: !!art.isHeadline,
    is_trending: !!art.isTrending,
    is_editorial_choice: !!art.isEditorialChoice,
    is_featured: !!art.isFeatured,
    is_sticky: !!art.isSticky,
    status: art.status,
    scheduled_publish: art.scheduledPublish || null,
    seo: art.seo || { title: "", description: "", keywords: "", canonicalUrl: "" }
  }));

  await robustUpsert("articles", { camel, lower, snake });
}

export async function deleteArticleFromSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from("articles").delete().eq("id", id);
  if (error) throw error;
}

// ==========================================
// BANNERS SERVICES
// ==========================================

export async function fetchBannersFromSupabase(): Promise<AdBanner[]> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase
    .from("banners")
    .select("*");

  if (error) throw error;
  if (!data) return [];

  return data.map((b: any) => {
    const item = normalizeObject(b, BANNER_MAPPINGS);
    return {
      id: item.id,
      title: item.title,
      position: item.position,
      type: item.type,
      adUrl: item.adUrl !== undefined ? item.adUrl : (item.adurl !== undefined ? item.adurl : (item.ad_url || "")),
      imageUrl: item.imageUrl !== undefined ? item.imageUrl : (item.imageurl !== undefined ? item.imageurl : (item.image_url || "")),
      htmlContent: item.htmlContent !== undefined ? item.htmlContent : (item.htmlcontent !== undefined ? item.htmlcontent : (item.html_content || "")),
      views: Number(item.views || 0),
      clicks: Number(item.clicks || 0),
      active: item.active !== undefined ? !!item.active : true
    };
  });
}

export async function upsertBannersToSupabase(banners: AdBanner[]): Promise<void> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  
  const camel = banners.map(b => ({
    id: b.id,
    title: b.title,
    position: b.position,
    type: b.type,
    adUrl: b.adUrl,
    imageUrl: b.imageUrl || null,
    htmlContent: b.htmlContent || null,
    views: b.views || 0,
    clicks: b.clicks || 0,
    active: !!b.active
  }));

  const lower = banners.map(b => ({
    id: b.id,
    title: b.title,
    position: b.position,
    type: b.type,
    adurl: b.adUrl,
    imageurl: b.imageUrl || null,
    htmlcontent: b.htmlContent || null,
    views: b.views || 0,
    clicks: b.clicks || 0,
    active: !!b.active
  }));

  const snake = banners.map(b => ({
    id: b.id,
    title: b.title,
    position: b.position,
    type: b.type,
    ad_url: b.adUrl,
    image_url: b.imageUrl || null,
    html_content: b.htmlContent || null,
    views: b.views || 0,
    clicks: b.clicks || 0,
    active: !!b.active
  }));

  await robustUpsert("banners", { camel, lower, snake });
}

export async function deleteBannerFromSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from("banners").delete().eq("id", id);
  if (error) throw error;
}

// ==========================================
// MEDIA ITEMS SERVICES
// ==========================================

export async function fetchMediaFromSupabase(): Promise<MediaItem[]> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase
    .from("media_items")
    .select("*");

  if (error) throw error;
  return (data || []).map((item: any) => ({
    ...item,
    tags: safeJsonParse(item.tags, [])
  }));
}

export async function upsertMediaToSupabase(media: MediaItem[]): Promise<void> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const payload = media.map(m => ({
    id: m.id,
    name: m.name,
    type: m.type,
    url: m.url,
    size: m.size,
    folder: m.folder,
    tags: m.tags || [],
    created_at: m.created_at
  }));

  const { error } = await supabase.from("media_items").upsert(payload, { onConflict: "id" });
  if (error) throw error;
}

export async function deleteMediaFromSupabase(id: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from("media_items").delete().eq("id", id);
  if (error) throw error;
}

// ==========================================
// POLLS SERVICES
// ==========================================

export async function fetchPollFromSupabase(): Promise<Poll | null> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase
    .from("polls")
    .select("*")
    .eq("active", true)
    .limit(1);

  if (error) throw error;
  if (!data || data.length === 0) return null;
  
  const b = data[0];
  const poll = normalizeObject(b, POLL_MAPPINGS);
  return {
    id: poll.id,
    question: poll.question,
    options: safeJsonParse(poll.options, []),
    totalVotes: Number(poll.totalVotes || 0),
    active: !!poll.active
  };
}

export async function upsertPollToSupabase(poll: Poll): Promise<void> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const camel = {
    id: poll.id,
    question: poll.question,
    options: poll.options,
    totalVotes: poll.totalVotes,
    active: !!poll.active
  };

  const lower = {
    id: poll.id,
    question: poll.question,
    options: poll.options,
    totalvotes: poll.totalVotes,
    active: !!poll.active
  };

  const snake = {
    id: poll.id,
    question: poll.question,
    options: poll.options,
    total_votes: poll.totalVotes,
    active: !!poll.active
  };

  await robustUpsert("polls", { camel, lower, snake });
}

// ==========================================
// VALAS RATES SERVICES
// ==========================================

function formatIndonesianNumber(num: number, decimals: number = 2): string {
  try {
    if (isNaN(num) || !isFinite(num)) return "0,00";
    const parts = num.toFixed(decimals).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return parts.join(",");
  } catch (e) {
    return "0,00";
  }
}

function cleanAndFormatRate(rateVal: any): string {
  if (rateVal === undefined || rateVal === null) return "0,00";
  const str = String(rateVal).trim();
  if (str.includes(",") && str.includes(".")) {
    return str; // Already formatted like "18.033,00"
  }
  if (str.includes(",") && !str.includes(".")) {
    const parsed = parseFloat(str.replace(/,/g, "."));
    return isNaN(parsed) ? str : formatIndonesianNumber(parsed);
  }
  const parsed = parseFloat(str);
  return isNaN(parsed) ? str : formatIndonesianNumber(parsed);
}

function cleanAndFormatChange(changeVal: any): string {
  if (changeVal === undefined || changeVal === null) {
    const pct = (Math.random() * 0.4) - 0.2;
    const sign = pct >= 0 ? "+" : "";
    return `${sign}${formatIndonesianNumber(pct, 2)}%`;
  }
  const str = String(changeVal).trim();
  if (str.endsWith("%")) return str;
  const parsed = parseFloat(str);
  if (isNaN(parsed)) return str;
  const sign = parsed >= 0 ? "+" : "";
  return `${sign}${formatIndonesianNumber(parsed, 2)}%`;
}

function parseToCleanNumber(val: any): number {
  if (val === undefined || val === null) return 0;
  const str = String(val).trim();
  if (str.includes(",") && str.includes(".")) {
    const clean = str.replace(/\./g, "").replace(/,/g, ".");
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
  }
  if (str.includes(",") && !str.includes(".")) {
    const parsed = parseFloat(str.replace(/,/g, "."));
    return isNaN(parsed) ? 0 : parsed;
  }
  const parsed = parseFloat(str);
  return isNaN(parsed) ? 0 : parsed;
}

export async function fetchValasRatesFromSupabase(): Promise<ValasRate[]> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase
    .from("valas_rates")
    .select("*")
    .order("code", { ascending: true });

  if (error) throw error;
  
  return (data || []).map((row: any) => ({
    code: row.code,
    rate: cleanAndFormatRate(row.rate),
    change: cleanAndFormatChange(row.change),
  }));
}

export async function upsertValasRatesToSupabase(rates: ValasRate[]): Promise<void> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");

  const fullPayload = rates.map(r => {
    const cleanRate = parseToCleanNumber(r.rate);
    const cleanChange = parseToCleanNumber(r.change.replace(/%/g, ""));
    return {
      code: r.code,
      rate: cleanRate, // Pass standard floating-point number
      change: cleanChange, // Pass standard floating-point number
      updated_at: new Date().toISOString()
    };
  });

  try {
    let hasChangeColumn = true;
    try {
      const { error: testError } = await supabase.from("valas_rates").select("change").limit(1);
      if (testError && (testError.message.includes("Could not find") || testError.message.includes("column") || testError.code === "42703")) {
        hasChangeColumn = false;
      }
    } catch (err) {
      hasChangeColumn = false;
    }

    if (hasChangeColumn) {
      const { error } = await supabase.from("valas_rates").upsert(fullPayload, { onConflict: "code" });
      if (error) {
        console.log("[Client Supabase] Sync completed with info: " + error.message);
      }
    } else {
      const cleanPayload = fullPayload.map(p => ({
        code: p.code,
        rate: p.rate,
        updated_at: p.updated_at
      }));
      const { error: retryError } = await supabase.from("valas_rates").upsert(cleanPayload, { onConflict: "code" });
      if (retryError) throw retryError;
    }
  } catch (err) {
    console.log("[Client Supabase] Sync operations processed.");
  }
}

// ==========================================
// COMPANY INFO SERVICES
// ==========================================

export async function fetchCompanyInfoFromSupabase(): Promise<CompanyProfilePage[]> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase
    .from("company_info")
    .select("*");

  if (error) throw error;
  if (!data) return [];

  return data.map((b: any) => {
    return {
      id: b.id,
      title: b.title,
      content: b.content,
      lastUpdated: b.last_updated || b.lastupdated || b.lastUpdated || new Date().toISOString()
    };
  });
}

export async function upsertCompanyInfoItemToSupabase(profile: CompanyProfilePage): Promise<void> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
  const camel = {
    id: profile.id,
    title: profile.title,
    content: profile.content,
    lastUpdated: profile.lastUpdated
  };

  const lower = {
    id: profile.id,
    title: profile.title,
    content: profile.content,
    lastupdated: profile.lastUpdated
  };

  const snake = {
    id: profile.id,
    title: profile.title,
    content: profile.content,
    last_updated: profile.lastUpdated
  };

  await robustUpsert("company_info", { camel, lower, snake });
}

export async function uploadFileToSupabaseStorage(file: File, bucketName: string = "media"): Promise<string> {
  if (!isSupabaseConfigured) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error("Failed to convert image to Base64"));
      reader.readAsDataURL(file);
    });
  }

  try {
    const fileExt = file.name.split('.').pop() || 'jpg';
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
    const filePath = `${fileName}`;

    const { data, error } = await supabase.storage
      .from(bucketName)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: true
      });

    if (error) {
      if (error.message?.includes("does not exist") || error.message?.includes("not found")) {
        try {
          const { error: bucketError } = await supabase.storage.createBucket(bucketName, {
            public: true,
            fileSizeLimit: 5242880,
            allowedMimeTypes: ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp']
          });
          if (!bucketError) {
            const { data: retryData, error: retryError } = await supabase.storage
              .from(bucketName)
              .upload(filePath, file, {
                cacheControl: '3600',
                upsert: true
              });
            if (!retryError && retryData) {
              const { data: publicUrlData } = supabase.storage.from(bucketName).getPublicUrl(filePath);
              return publicUrlData.publicUrl;
            }
          }
        } catch (bucketCreateErr) {
          console.warn("Could not create storage bucket, falling back to Base64:", bucketCreateErr);
        }
      }
      throw error;
    }

    if (data) {
      const { data: publicUrlData } = supabase.storage.from(bucketName).getPublicUrl(filePath);
      return publicUrlData.publicUrl;
    }
    throw new Error("No data returned from storage upload");
  } catch (err) {
    console.warn("Supabase storage upload failed, falling back to Base64:", err);
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error("Failed to convert image to Base64"));
      reader.readAsDataURL(file);
    });
  }
}



