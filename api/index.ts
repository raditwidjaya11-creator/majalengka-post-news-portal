import fs from "fs";
import path from "path";
import { fetchArticles } from "../lib/db";
import { slugify, injectSEOMetadata, injectGeneralSEOMetadata } from "../services/seo";

export default async function handler(req: any, res: any) {
  console.log("[API LOG] GET /api/index (SEO router) called with URL:", req.url);
  try {
    const host = req.headers.host || "www.majalengkapost.web.id";
    const protocol = req.headers["x-forwarded-proto"] || "https";
    const baseUrl = `${protocol}://${host}`;

    // Read index.html from dist with fallbacks to prevent 500 crashes
    let html = "";
    const indexPath = path.join(process.cwd(), "dist", "index.html");
    const rootIndexPath = path.join(process.cwd(), "index.html");

    if (fs.existsSync(indexPath)) {
      html = fs.readFileSync(indexPath, "utf-8");
    } else if (fs.existsSync(rootIndexPath)) {
      console.log("[SEO Router] dist/index.html not found, falling back to root index.html");
      html = fs.readFileSync(rootIndexPath, "utf-8");
    } else {
      console.warn("[SEO Router] No index.html found. Using default HTML shell.");
      html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Majalengka Post</title>
</head>
<body>
  <div id="root"></div>
</body>
</html>`;
    }

    // Check if the URL is an article route
    const urlPath = req.url || "/";
    const articleMatch = urlPath.match(/\/(artikel|berita)\/([a-zA-Z0-9_-]+)/);

    if (articleMatch) {
      const slug = articleMatch[2];
      const articlesList = await fetchArticles();
      const article = articlesList.find((art: any) => slugify(art.title) === slug);

      if (article) {
        const seoHtml = injectSEOMetadata(html, article, baseUrl);
        res.setHeader("Content-Type", "text/html");
        return res.status(200).send(seoHtml);
      }
    }

    // Default: Inject general SEO meta tags
    const generalSeoHtml = injectGeneralSEOMetadata(html, baseUrl);
    res.setHeader("Content-Type", "text/html");
    return res.status(200).send(generalSeoHtml);

  } catch (error: any) {
    console.error("Error in SEO router handler:", error);
    return res.status(500).send("Internal Server Error during HTML generation");
  }
}
