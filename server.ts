import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { fetchArticles } from "./api/lib/db";
import { runAssistantCommand } from "./services/assistant";
import { moderateComment } from "./services/moderate";
import { generateNewsDigest } from "./services/newsDigest";
import newsDigestHandler from "./api/news-digest";
import { getLatestRates } from "./services/valas";
import valasLatestHandler from "./api/valas/latest";
import { slugify, injectSEOMetadata, injectGeneralSEOMetadata, generateSitemapXML, generateRobotsTxt } from "./services/seo";

const app = express();
const PORT = parseInt(process.env.PORT || "3000", 10);

app.use(express.json());

// Helper to determine the current protocol and host for local or deployment environments
function getBaseUrl(req: express.Request): string {
  const host = req.headers.host || `localhost:${PORT}`;
  const protocol = req.headers["x-forwarded-proto"] || "https";
  return `${protocol}://${host}`;
}

// ==========================
// API ROUTES
// ==========================

// 1. Assistant Editorial Route
app.post("/api/gemini/assistant", async (req, res) => {
  const { action, text, options } = req.body || {};
  if (!text) {
    return res.status(400).json({ success: false, error: "Text is required." });
  }
  try {
    const result = await runAssistantCommand(action, text, options);
    return res.json(result);
  } catch (err: any) {
    console.error("Error in local assistant API:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Comments Moderation
app.post("/api/gemini/moderate", async (req, res) => {
  const { commentText } = req.body || {};
  if (!commentText) {
    return res.status(400).json({ success: false, error: "Comment text is required." });
  }
  try {
    const result = await moderateComment(commentText);
    return res.json(result);
  } catch (err: any) {
    console.error("Error in local moderation API:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 3. News Digest
app.get(["/api/news/digest", "/api/news-digest"], newsDigestHandler);

// 4. Kurs Valas Rates
app.get("/api/valas/latest", valasLatestHandler);

// 5. Health Check
app.get("/api/health", (req, res) => {
  return res.json({ success: true, status: "ok", timestamp: new Date().toISOString() });
});

// 5b. Supabase Runtime Config Delivery
app.get("/api/supabase/config", (req, res) => {
  return res.json({
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  });
});

// 6. Fetch Articles
app.get("/api/articles", async (req, res) => {
  try {
    const articles = await fetchArticles();
    return res.json({ success: true, count: articles.length, articles });
  } catch (err: any) {
    console.error("Error in local articles API:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================
// MIDDLEWARES & STATICS
// ==========================

async function startServer() {
  let vite: any = null;

  // SEO: robots.txt
  app.get("/robots.txt", (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.type("text/plain");
    res.send(generateRobotsTxt(baseUrl));
  });

  // SEO: sitemap.xml
  app.get("/sitemap.xml", async (req, res) => {
    try {
      const baseUrl = getBaseUrl(req);
      const xml = await generateSitemapXML(baseUrl);
      res.type("application/xml");
      res.send(xml);
    } catch (err: any) {
      console.error("Error in local sitemap.xml route:", err);
      res.status(500).send("Error generating sitemap");
    }
  });

  // SEO: Article Route Metadata injection
  app.get(["/artikel/:slug", "/berita/:slug"], async (req, res, next) => {
    const { slug } = req.params;
    const baseUrl = getBaseUrl(req);
    try {
      const articlesList = await fetchArticles();
      const article = articlesList.find((art: any) => slugify(art.title) === slug);

      if (article) {
        let html = "";
        if (process.env.NODE_ENV !== "production" && vite) {
          const rawHtml = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf-8");
          html = await vite.transformIndexHtml(req.url, rawHtml);
        } else {
          html = fs.readFileSync(path.join(process.cwd(), "dist", "index.html"), "utf-8");
        }

        const seoHtml = injectSEOMetadata(html, article, baseUrl);
        return res.send(seoHtml);
      }
    } catch (err) {
      console.error("Error generating local article SEO page:", err);
    }
    next();
  });

  // SEO: Home Route Metadata injection
  app.get("/", async (req, res, next) => {
    const baseUrl = getBaseUrl(req);
    try {
      let html = "";
      if (process.env.NODE_ENV !== "production" && vite) {
        const rawHtml = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf-8");
        html = await vite.transformIndexHtml(req.url, rawHtml);
      } else if (fs.existsSync(path.join(process.cwd(), "dist", "index.html"))) {
        html = fs.readFileSync(path.join(process.cwd(), "dist", "index.html"), "utf-8");
      } else {
        return next();
      }

      const seoHtml = injectGeneralSEOMetadata(html, baseUrl);
      return res.send(seoHtml);
    } catch (err) {
      console.error("Error generating local home SEO page:", err);
      return next();
    }
  });

  // Setup Hot Module Replacement/Middleware or Production static serving
  if (process.env.NODE_ENV !== "production") {
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    app.use("*", async (req, res) => {
  const url = req.originalUrl;

  try {
    let template = fs.readFileSync(
      path.resolve("index.html"),
      "utf-8"
    );

    template = await vite.transformIndexHtml(url, template);

    res.status(200).set({ "Content-Type": "text/html" }).end(template);
  } catch (e) {
    vite.ssrFixStacktrace(e as Error);
    console.error(e);
    res.status(500).end((e as Error).message);
  }
});
    console.log("[Vite] Development server middleware loaded.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("[Express] Production static server loaded from dist.");
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Express server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});

export default app;

