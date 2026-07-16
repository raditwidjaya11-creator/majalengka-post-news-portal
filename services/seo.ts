import fs from "fs";
import path from "path";
import { fetchArticles } from "../api/lib/db";

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

export function injectSEOMetadata(html: string, article: any, baseUrl: string) {
  const slug = slugify(article.title);
  const articleUrl = `${baseUrl}/artikel/${slug}`;
  const title = `${article.title} | Majalengka Post`;
  const description = article.summary || article.subTitle || "Berita terpercaya dari Majalengka Post.";
  const keywords = (article.seo?.keywords || (Array.isArray(article.tags) ? article.tags.join(", ") : "") || "majalengka, berita, majalengka post");
  
  // Thumbnail handling
  let imageUrl = article.coverImage;
  if (!imageUrl || imageUrl.trim() === "") {
    imageUrl = `${baseUrl}/default-share.jpg`; // Fallback
  } else if (!imageUrl.startsWith("https")) {
    imageUrl = `${baseUrl}${imageUrl}`;
  }

  const authorName = article.author || "Redaksi Majalengka Post";
  const datePublished = article.date ? new Date(article.date).toISOString() : new Date().toISOString();
  
  // Custom SEO tags from article if they exist
  const finalTitle = article.seo?.title ? `${article.seo.title} | Majalengka Post` : title;
  const finalDescription = article.seo?.description || description;

  // Generate structured data
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": article.title,
    "image": [imageUrl],
    "datePublished": datePublished,
    "dateModified": datePublished,
    "author": [{
      "@type": "Person",
      "name": authorName,
      "url": baseUrl
    }],
    "publisher": {
      "@type": "Organization",
      "name": "Majalengka Post",
      "logo": {
        "@type": "ImageObject",
        "url": `${baseUrl}/src/assets/images/majalengka_post_logo_1783851016975.jpg`
      }
    },
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": articleUrl
    }
  };

  const seoMetaTags = `
    <title>${finalTitle}</title>
    <meta name="description" content="${finalDescription}" />
    <meta name="keywords" content="${keywords}" />
    <link rel="canonical" href="${articleUrl}" />
    
    <!-- Open Graph / Facebook -->
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Majalengka Post" />
    <meta property="og:title" content="${finalTitle}" />
    <meta property="og:description" content="${finalDescription}" />
    <meta property="og:image" content="${imageUrl}" />
    <meta property="og:url" content="${articleUrl}" />
    <meta property="og:locale" content="id_ID" />
    
    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${finalTitle}" />
    <meta name="twitter:description" content="${finalDescription}" />
    <meta name="twitter:image" content="${imageUrl}" />

    <!-- Structured Data -->
    <script type="application/ld+json">
      ${JSON.stringify(structuredData, null, 2)}
    </script>
  `;

  // Remove existing title tag if any to avoid duplicates
  let processedHtml = html.replace(/<title>.*?<\/title>/gi, "");
  
  // Inject into <head>
  processedHtml = processedHtml.replace("</head>", `${seoMetaTags}\n</head>`);
  
  return processedHtml;
}

export function injectGeneralSEOMetadata(html: string, baseUrl: string) {
  const title = "Majalengka Post - Portal Berita Terpercaya";
  const description = "Majalengka Post menyajikan berita terkini, akurat, dan terpercaya seputar Majalengka, Jawa Barat, Nasional, Politik, dan Ekonomi.";
  const imageUrl = `${baseUrl}/default-share.jpg`;

  const seoMetaTags = `
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${baseUrl}/" />
    
    <!-- Open Graph / Facebook -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Majalengka Post" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${imageUrl}" />
    <meta property="og:url" content="${baseUrl}/" />
    <meta property="og:locale" content="id_ID" />
    
    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${imageUrl}" />
  `;

  let processedHtml = html.replace(/<title>.*?<\/title>/gi, "");
  processedHtml = processedHtml.replace("</head>", `${seoMetaTags}\n</head>`);
  return processedHtml;
}

export async function generateSitemapXML(baseUrl: string): Promise<string> {
  const articlesList = await fetchArticles();
  
  let sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <!-- Home Page -->
  <url>
    <loc>${baseUrl}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
`;

  // Add categories
  const categories = ["Nasional", "Politik", "Pemerintahan", "Daerah", "Hukum", "Kriminal", "Ekonomi", "Bisnis", "Teknologi", "Religi"];
  categories.forEach(cat => {
    sitemapIndex += `  <url>
    <loc>${baseUrl}/?kategori=${encodeURIComponent(cat.toLowerCase())}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>\n`;
  });

  // Add articles
  articlesList.forEach((art: any) => {
    const slug = slugify(art.title);
    sitemapIndex += `  <url>
    <loc>${baseUrl}/artikel/${slug}</loc>
    <lastmod>${art.date || new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>\n`;
  });

  sitemapIndex += `</urlset>`;
  return sitemapIndex;
}

export function generateRobotsTxt(baseUrl: string): string {
  return `User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml`;
}
