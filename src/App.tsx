import React, { useState, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import HeaderNav from "./components/HeaderNav";
import Footer from "./components/Footer";
import PublicPortal from "./components/PublicPortal";
import CMSDashboard from "./components/CMSDashboard";
import ThemeConfigurator, { PresetTheme, THEME_PRESETS } from "./components/ThemeConfigurator";
import { Article, ArticleStatus, UserRole, AdBanner, MediaItem, InternalNotification, Poll, ValasRate } from "./types";
import { 
  INITIAL_ARTICLES, 
  INITIAL_BANNERS, 
  INITIAL_MEDIA_ITEMS, 
  INITIAL_NOTIFICATIONS, 
  INITIAL_POLL,
  DEFAULT_COMPANY_PROFILES
} from "../api/lib/mockData";
import CompanyProfile, { CompanyProfilePage } from "./components/CompanyProfile";
import { Palette, Sliders, Newspaper, Eye, ShieldAlert, BookOpen, Lock, Unlock, KeyRound, Home, Video, Layers, User, Moon, Sun, Sparkles, Database, CloudLightning, CheckCircle2, AlertTriangle, RefreshCw, Copy, ExternalLink, HelpCircle } from "lucide-react";
import { slugify } from "./utils/slugify";
import logoImg from "./assets/images/majalengka_post_logo_1783851016975.jpg";
import { 
  isSupabaseConfigured,
  getIsSupabaseConfigured,
  initializeSupabase,
  fetchArticlesFromSupabase,
  upsertArticlesToSupabase,
  deleteArticleFromSupabase,
  fetchBannersFromSupabase,
  upsertBannersToSupabase,
  deleteBannerFromSupabase,
  fetchMediaFromSupabase,
  upsertMediaToSupabase,
  fetchPollFromSupabase,
  upsertPollToSupabase,
  upsertValasRatesToSupabase,
  fetchCompanyInfoFromSupabase,
  upsertCompanyInfoItemToSupabase,
  isTableMissingError,
  SUPABASE_SQL_SCHEMA
} from "./lib/supabase";


export default function App() {
  const getSiteOrigin = () => {
    try {
      if (window.location.origin && window.location.origin !== "null") {
        return window.location.origin;
      }
      return window.location.protocol + "//" + window.location.host;
    } catch (e) {
      return "https://www.majalengkapost.web.id";
    }
  };
  
  // 1. Core Databases & Mock State Store
  const [articles, setArticles] = useState<Article[]>(() => {
    try {
      const saved = localStorage.getItem("kabarnegara_articles");
      return saved ? JSON.parse(saved) : INITIAL_ARTICLES;
    } catch (e) {
      console.warn("Failed to parse local articles:", e);
      return INITIAL_ARTICLES;
    }
  });

  const [banners, setBanners] = useState<AdBanner[]>(() => {
    try {
      const saved = localStorage.getItem("kabarnegara_banners");
      return saved ? JSON.parse(saved) : INITIAL_BANNERS;
    } catch (e) {
      console.warn("Failed to parse local banners:", e);
      return INITIAL_BANNERS;
    }
  });

  const [valasRates, setValasRates] = useState<ValasRate[]>(() => {
    try {
      const saved = localStorage.getItem("majalengkapost_valas");
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn("Failed to parse local valas:", e);
    }
    return [
      { code: "USD/IDR", rate: "16.385,00", change: "-0,18%" },
      { code: "EUR/IDR", rate: "17.654,20", change: "+0,24%" },
      { code: "SGD/IDR", rate: "12.115,80", change: "-0,08%" },
      { code: "JPY/IDR", rate: "101,42", change: "+0,32%" },
      { code: "CNY/IDR", rate: "2.248,50", change: "-0,15%" }
    ];
  });

  useEffect(() => {
    localStorage.setItem("majalengkapost_valas", JSON.stringify(valasRates));
  }, [valasRates]);

  const [mediaItems, setMediaItems] = useState<MediaItem[]>(() => {
    try {
      const saved = localStorage.getItem("kabarnegara_media");
      return saved ? JSON.parse(saved) : INITIAL_MEDIA_ITEMS;
    } catch (e) {
      console.warn("Failed to parse local media:", e);
      return INITIAL_MEDIA_ITEMS;
    }
  });
  const [notifications, setNotifications] = useState<InternalNotification[]>(INITIAL_NOTIFICATIONS);
  const [activePoll, setActivePoll] = useState<Poll>(() => {
    try {
      const saved = localStorage.getItem("kabarnegara_poll");
      return saved ? JSON.parse(saved) : INITIAL_POLL;
    } catch (e) {
      console.warn("Failed to parse local poll:", e);
      return INITIAL_POLL;
    }
  });

  // 2. Global UI Configurations
  const [currentCategory, setCurrentCategory] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [isAdminView, setIsAdminView] = useState<boolean>(false);
  const [activeRole, setActiveRole] = useState<UserRole>(UserRole.PEMIMPIN_REDAKSI);
  const [showThemePanel, setShowThemePanel] = useState<boolean>(false);
  const [activeBottomTab, setActiveBottomTab] = useState<string>("beranda");
  const [showCategoryModal, setShowCategoryModal] = useState<boolean>(false);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);

  // Supabase Integration States
  const [supabaseStatus, setSupabaseStatus] = useState<"idle" | "syncing" | "success" | "error" | "missing_tables" | "unconfigured">("idle");
  const [supabaseErrorMsg, setSupabaseErrorMsg] = useState<string>("");
  const [showSqlModal, setShowSqlModal] = useState<boolean>(false);
  const [sqlCopied, setSqlCopied] = useState<boolean>(false);


  // 3. Editorial Portal Access Gate for "Pembaca" (Reader-only by default)
  const [isRedaksiUnlocked, setIsRedaksiUnlocked] = useState<boolean>(() => {
    return localStorage.getItem("kabarnegara_redaksi_unlocked") === "true";
  });
  const [redaksiPin, setRedaksiPin] = useState<string>(() => {
    return localStorage.getItem("kabarnegara_redaksi_pin") || "1234";
  });
  const [showUnlockModal, setShowUnlockModal] = useState<boolean>(false);
  const [unlockPassword, setUnlockPassword] = useState<string>("");
  const [unlockError, setUnlockError] = useState<string>("");

  // 4. Theme Branding Customization States
  const [currentTheme, setCurrentTheme] = useState<PresetTheme>(THEME_PRESETS[0]);
  const [fontFamily, setFontFamily] = useState<string>("font-sans");
  const [density, setDensity] = useState<"compact" | "normal" | "spacious">("normal");

  // 5. Company Profiles
  const [companyProfiles, setCompanyProfiles] = useState<CompanyProfilePage[]>(() => {
    try {
      const saved = localStorage.getItem("majalengkapost_company_profiles");
      return saved ? JSON.parse(saved) : DEFAULT_COMPANY_PROFILES;
    } catch (e) {
      console.warn("Failed to parse local company profiles:", e);
      return DEFAULT_COMPANY_PROFILES;
    }
  });

  const [activeCompanyPage, setActiveCompanyPage] = useState<"redaksi" | "karir" | "kontak" | "iklan" | null>(null);

  const handleUpdateCompanyProfile = async (updatedProfile: CompanyProfilePage) => {
    const profileWithTime = { ...updatedProfile, lastUpdated: new Date().toISOString() };
    setCompanyProfiles(prev => 
      prev.map(p => p.id === updatedProfile.id ? profileWithTime : p)
    );
    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      try {
        await upsertCompanyInfoItemToSupabase(profileWithTime);
      } catch (err) {
        console.error("Error updating company profile in Supabase:", err);
      }
    }
  };

  useEffect(() => {
    localStorage.setItem("majalengkapost_company_profiles", JSON.stringify(companyProfiles));
  }, [companyProfiles]);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === "#redaksi") {
        setActiveCompanyPage("redaksi");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash === "#karir") {
        setActiveCompanyPage("karir");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash === "#kontak") {
        setActiveCompanyPage("kontak");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash === "#iklan") {
        setActiveCompanyPage("iklan");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash === "" || hash === "#") {
        setActiveCompanyPage(null);
      }
    };
    window.addEventListener("hashchange", handleHashChange);
    handleHashChange();
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  // Save changes to localStorage for persistence
  useEffect(() => {
    localStorage.setItem("kabarnegara_articles", JSON.stringify(articles));
  }, [articles]);

  useEffect(() => {
    localStorage.setItem("kabarnegara_banners", JSON.stringify(banners));
  }, [banners]);

  useEffect(() => {
    localStorage.setItem("kabarnegara_poll", JSON.stringify(activePoll));
  }, [activePoll]);

  useEffect(() => {
    localStorage.setItem("kabarnegara_media", JSON.stringify(mediaItems));
  }, [mediaItems]);

  useEffect(() => {
    localStorage.setItem("kabarnegara_redaksi_unlocked", isRedaksiUnlocked ? "true" : "false");
  }, [isRedaksiUnlocked]);

  // Apply Dark Mode Class name & Dynamic Branding Colors
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [darkMode]);

  useEffect(() => {
    // Inject dynamic root variables for CSS
    document.documentElement.style.setProperty("--primary-color", currentTheme.primary);
    document.documentElement.style.setProperty("--secondary-color", currentTheme.secondary);
  }, [currentTheme]);

  // Load data from Supabase on mount
  useEffect(() => {
    async function loadSupabaseData() {
      setSupabaseStatus("syncing");
      try {
        // Try to fetch credentials from the server at runtime
        try {
          const configRes = await fetch("/api/supabase/config");
          if (configRes.ok) {
            const configData = await configRes.json();
            if (configData.supabaseUrl && configData.supabaseAnonKey) {
              initializeSupabase(configData.supabaseUrl, configData.supabaseAnonKey);
            }
          }
        } catch (configErr) {
          console.warn("Failed to fetch runtime Supabase config, falling back to static/env", configErr);
        }

        if (!getIsSupabaseConfigured()) {
          setSupabaseStatus("unconfigured");
          return;
        }

        // 1. Fetch articles
        let fetchedArticles: Article[] = [];
        try {
          fetchedArticles = await fetchArticlesFromSupabase();
          if (fetchedArticles.length === 0) {
            // Seed database
            await upsertArticlesToSupabase(INITIAL_ARTICLES);
            fetchedArticles = INITIAL_ARTICLES;
          }
          setArticles(fetchedArticles);
        } catch (err: any) {
          if (isTableMissingError(err)) {
            setSupabaseStatus("missing_tables");
            setSupabaseErrorMsg(err.message || "Tabel 'articles' belum terbuat.");
            return;
          }
          throw err;
        }

        // 2. Fetch banners
        let fetchedBanners: AdBanner[] = [];
        try {
          fetchedBanners = await fetchBannersFromSupabase();
          if (fetchedBanners.length === 0) {
            await upsertBannersToSupabase(INITIAL_BANNERS);
            fetchedBanners = INITIAL_BANNERS;
          }
          setBanners(fetchedBanners);
        } catch (err: any) {
          if (isTableMissingError(err)) {
            setSupabaseStatus("missing_tables");
            setSupabaseErrorMsg(err.message || "Tabel 'banners' belum terbuat.");
            return;
          }
          throw err;
        }

        // 3. Fetch media items
        let fetchedMedia: MediaItem[] = [];
        try {
          fetchedMedia = await fetchMediaFromSupabase();
          if (fetchedMedia.length === 0) {
            await upsertMediaToSupabase(INITIAL_MEDIA_ITEMS);
            fetchedMedia = INITIAL_MEDIA_ITEMS;
          }
          setMediaItems(fetchedMedia);
        } catch (err: any) {
          if (isTableMissingError(err)) {
            setSupabaseStatus("missing_tables");
            setSupabaseErrorMsg(err.message || "Tabel 'media_items' belum terbuat.");
            return;
          }
          throw err;
        }

        // 4. Fetch poll
        try {
          const fetchedPoll = await fetchPollFromSupabase();
          if (!fetchedPoll) {
            await upsertPollToSupabase(INITIAL_POLL);
          } else {
            setActivePoll(fetchedPoll);
          }
        } catch (err: any) {
          if (isTableMissingError(err)) {
            setSupabaseStatus("missing_tables");
            setSupabaseErrorMsg(err.message || "Tabel 'polls' belum terbuat.");
            return;
          }
          throw err;
        }

        // 5. Fetch company profiles
        try {
          let fetchedProfiles = await fetchCompanyInfoFromSupabase();
          if (fetchedProfiles.length === 0) {
            // Seed database
            for (const profile of DEFAULT_COMPANY_PROFILES) {
              await upsertCompanyInfoItemToSupabase(profile);
            }
            fetchedProfiles = DEFAULT_COMPANY_PROFILES;
          }
          setCompanyProfiles(fetchedProfiles);
        } catch (err: any) {
          if (isTableMissingError(err)) {
            setSupabaseStatus("missing_tables");
            setSupabaseErrorMsg(err.message || "Tabel 'company_info' belum terbuat.");
            return;
          }
          throw err;
        }

        setSupabaseStatus("success");
      } catch (err: any) {
        console.error("Error loading Supabase data:", err);
        setSupabaseStatus("error");
        setSupabaseErrorMsg(err.message || "Gagal menghubungi server Supabase.");
      }
    }

    loadSupabaseData();
  }, []);

  useEffect(() => {
    async function loadValasRates() {
      try {
        const res = await fetch("/api/valas/latest");
        if (!res.ok) {
          const errorText = await res.text();
          console.error("Forex rate auto-fetch error (status " + res.status + "):", errorText);
          return;
        }
        const data = await res.json();
        if (data && data.rates) {
          setValasRates(data.rates);
        }
      } catch (err) {
        console.error("Failed to automatically fetch latest forex rates:", err);
      }
    }
    loadValasRates();
  }, []);

  const handleForceSync = async () => {
    if (!getIsSupabaseConfigured()) return;
    setSupabaseStatus("syncing");
    try {
      await upsertArticlesToSupabase(articles);
      await upsertBannersToSupabase(banners);
      await upsertMediaToSupabase(mediaItems);
      await upsertPollToSupabase(activePoll);
      await upsertValasRatesToSupabase(valasRates);
      for (const profile of companyProfiles) {
        await upsertCompanyInfoItemToSupabase(profile);
      }
      setSupabaseStatus("success");
    } catch (err: any) {
      console.error("Manual sync failed:", err);
      if (isTableMissingError(err)) {
        setSupabaseStatus("missing_tables");
      } else {
        setSupabaseStatus("error");
        setSupabaseErrorMsg(err.message || "Gagal sinkronisasi data.");
      }
    }
  };


  // 5. URL Router & Slug-based URL updates when article selection changes
  useEffect(() => {
    try {
      if (selectedArticle) {
        const slug = slugify(selectedArticle.title);
        const targetPath = `/artikel/${slug}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ articleId: selectedArticle.id }, "", targetPath);
        }
      } else {
        if (window.location.pathname !== "/" && !window.location.pathname.startsWith("/api/")) {
          window.history.pushState({}, "", "/");
        }
      }
    } catch (e) {
      console.warn("Failed to update history state (could be running in a sandboxed iframe):", e);
    }
  }, [selectedArticle]);

  // Initial load or Back/Forward navigation sync
  useEffect(() => {
    const parseUrlAndRoute = () => {
      const path = window.location.pathname;
      const match = path.match(/^\/(artikel|berita)\/([^/]+)$/);
      if (match) {
        const slug = match[2];
        const found = articles.find(a => slugify(a.title) === slug);
        if (found) {
          setSelectedArticle(found);
          return;
        }
      }
      
      // Fallback query parameters: ?artikel=slug
      const params = new URLSearchParams(window.location.search);
      const paramSlug = params.get("artikel");
      if (paramSlug) {
        const found = articles.find(a => slugify(a.title) === paramSlug);
        if (found) {
          setSelectedArticle(found);
          return;
        }
      }

      setSelectedArticle(null);
    };

    parseUrlAndRoute();
    window.addEventListener("popstate", parseUrlAndRoute);
    return () => window.removeEventListener("popstate", parseUrlAndRoute);
  }, [articles]);

  // Helper lists
  const breakingNewsList = articles
    .filter(a => a.status === ArticleStatus.PUBLISHED && a.isBreaking)
    .map(a => `${a.location}: ${a.title}`);

  const defaultBreakingFallback = [
    "Pemerintah Resmi Luncurkan Blueprint AI Nasional Untuk Pelayanan Publik Cerdas",
    "Jalan Tol Trans-Sumatera Koridor Utama Lampung Hingga Aceh Tersambung Penuh Bulan Ini",
    "Motor Listrik Pintar Karya Anak Bangsa Bandung Sabet Penghargaan Desain Terbaik di Swiss"
  ];

  const activeBreakingNews = breakingNewsList.length > 0 ? breakingNewsList : defaultBreakingFallback;

  // Handler functions
  const handleAddArticle = (newArt: Article) => {
    setArticles(prev => [newArt, ...prev]);
    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      upsertArticlesToSupabase([newArt]).catch(err => {
        console.warn("Failed to sync new article to Supabase:", err);
        if (isTableMissingError(err)) {
          setSupabaseStatus("missing_tables");
          setSupabaseErrorMsg(err.message || "Tabel 'articles' belum terbuat di database.");
        }
      });
    }
  };

  const handleUpdateArticle = (updatedArt: Article) => {
    setArticles(prev => prev.map(a => a.id === updatedArt.id ? updatedArt : a));
    // Sync active view if detail is open
    if (selectedArticle && selectedArticle.id === updatedArt.id) {
      setSelectedArticle(updatedArt);
    }
    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      upsertArticlesToSupabase([updatedArt]).catch(err => {
        console.warn("Failed to sync updated article to Supabase:", err);
        if (isTableMissingError(err)) {
          setSupabaseStatus("missing_tables");
          setSupabaseErrorMsg(err.message || "Tabel 'articles' belum terbuat di database.");
        }
      });
    }
  };

  const handleDeleteArticle = (id: string) => {
    setArticles(prev => prev.filter(a => a.id !== id));
    if (selectedArticle && selectedArticle.id === id) {
      setSelectedArticle(null);
    }
    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      deleteArticleFromSupabase(id).catch(err => {
        console.warn("Failed to delete article from Supabase:", err);
        if (isTableMissingError(err)) {
          setSupabaseStatus("missing_tables");
          setSupabaseErrorMsg(err.message || "Tabel 'articles' belum terbuat di database.");
        }
      });
    }
  };

  const handleAddBanner = (newBan: AdBanner) => {
    setBanners(prev => [newBan, ...prev]);
    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      upsertBannersToSupabase([newBan]).catch(err => {
        console.warn("Failed to sync new banner to Supabase:", err);
        if (isTableMissingError(err)) {
          setSupabaseStatus("missing_tables");
          setSupabaseErrorMsg(err.message || "Tabel 'banners' belum terbuat di database.");
        }
      });
    }
  };

  const handleUpdateBanner = (updatedBan: AdBanner) => {
    setBanners(prev => prev.map(b => b.id === updatedBan.id ? updatedBan : b));
    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      upsertBannersToSupabase([updatedBan]).catch(err => {
        console.warn("Failed to sync banner to Supabase:", err);
        if (isTableMissingError(err)) {
          setSupabaseStatus("missing_tables");
          setSupabaseErrorMsg(err.message || "Tabel 'banners' belum terbuat di database.");
        }
      });
    }
  };

  const handleDeleteBanner = (id: string) => {
    setBanners(prev => prev.filter(b => b.id !== id));
    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      deleteBannerFromSupabase(id).catch(err => {
        console.warn("Failed to delete banner from Supabase:", err);
        if (isTableMissingError(err)) {
          setSupabaseStatus("missing_tables");
          setSupabaseErrorMsg(err.message || "Tabel 'banners' belum terbuat di database.");
        }
      });
    }
  };

  const handleAddMedia = (newMedia: MediaItem) => {
    setMediaItems(prev => [newMedia, ...prev]);
    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      upsertMediaToSupabase([newMedia]).catch(err => {
        console.warn("Failed to sync media item to Supabase:", err);
        if (isTableMissingError(err)) {
          setSupabaseStatus("missing_tables");
          setSupabaseErrorMsg(err.message || "Tabel 'media_items' belum terbuat di database.");
        }
      });
    }
  };

  const handleVotePoll = (optionId: string) => {
    let updatedPoll: Poll | null = null;
    setActivePoll(prev => {
      const updatedOptions = prev.options.map(opt => {
        if (opt.id === optionId) {
          return { ...opt, votes: opt.votes + 1 };
        }
        return opt;
      });
      updatedPoll = {
        ...prev,
        options: updatedOptions,
        totalVotes: prev.totalVotes + 1
      };
      return updatedPoll;
    });

    if (getIsSupabaseConfigured() && supabaseStatus === "success") {
      setTimeout(() => {
        if (updatedPoll) {
          upsertPollToSupabase(updatedPoll).catch(err => {
            console.warn("Failed to sync poll to Supabase:", err);
            if (isTableMissingError(err)) {
              setSupabaseStatus("missing_tables");
              setSupabaseErrorMsg(err.message || "Tabel 'polls' belum terbuat di database.");
            }
          });
        }
      }, 50);
    }
  };


  const handleUpdateRedaksiPin = (newPin: string) => {
    setRedaksiPin(newPin);
    localStorage.setItem("kabarnegara_redaksi_pin", newPin);
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPassword = unlockPassword.trim().toLowerCase();
    // Support custom PIN or default built-in credentials
    if (cleanPassword === redaksiPin.toLowerCase() || cleanPassword === "1234" || cleanPassword === "majalengka123" || cleanPassword === "admin" || cleanPassword === "majalengka") {
      setIsRedaksiUnlocked(true);
      setShowUnlockModal(false);
      setUnlockPassword("");
      setUnlockError("");
    } else {
      setUnlockError("Kata Sandi Redaksi salah. Hubungi Pemred atau coba lagi.");
    }
  };

  const helmetTitle = selectedArticle 
    ? `${selectedArticle.seo?.title || selectedArticle.title} | Majalengka Post`
    : currentCategory 
      ? `${currentCategory} | Majalengka Post`
      : "Majalengka Post - Portal Berita Terpercaya";

  const helmetDesc = selectedArticle
    ? selectedArticle.seo?.description || selectedArticle.summary || selectedArticle.subTitle || "Berita terpercaya dari Majalengka Post."
    : "Majalengka Post menyajikan berita terkini, akurat, dan terpercaya seputar Majalengka, Jawa Barat, Nasional, Politik, dan Ekonomi.";

  const helmetKeywords = selectedArticle
    ? selectedArticle.seo?.keywords || (Array.isArray(selectedArticle.tags) ? selectedArticle.tags.join(", ") : "") || "majalengka, berita, majalengka post"
    : "majalengka, berita, portal berita, jawa barat, politik, ekonomi";

  const helmetCanonical = selectedArticle
    ? `${getSiteOrigin()}/artikel/${slugify(selectedArticle.title)}`
    : `${getSiteOrigin()}/`;

  let helmetImage = selectedArticle?.coverImage || "/default-share.jpg";
  if (helmetImage && !helmetImage.startsWith("http") && !helmetImage.startsWith("/")) {
    helmetImage = `/${helmetImage}`;
  }
  const helmetFullImage = helmetImage.startsWith("http") ? helmetImage : `${getSiteOrigin()}${helmetImage}`;

  // Dynamically resolve logo URL using Vite's imported asset
  const resolvedLogoUrl = logoImg.startsWith("http") ? logoImg : `${getSiteOrigin()}${logoImg.startsWith("/") ? "" : "/"}${logoImg}`;

  // JSON-LD Organization Schema (specifically NewsMediaOrganization for search indexers)
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "NewsMediaOrganization",
    "@id": `${getSiteOrigin()}/#organization`,
    "name": "Majalengka Post",
    "alternateName": ["MajalengkaPost", "Portal Berita Majalengka Post"],
    "url": `${getSiteOrigin()}/`,
    "logo": {
      "@type": "ImageObject",
      "@id": `${getSiteOrigin()}/#logo`,
      "url": resolvedLogoUrl,
      "caption": "Majalengka Post Logo"
    },
    "sameAs": [
      "https://facebook.com/majalengkapost",
      "https://twitter.com/majalengkapost",
      "https://instagram.com/majalengkapost"
    ],
    "contactPoint": {
      "@type": "ContactPoint",
      "contactType": "editorial board",
      "email": "redaksi@majalengkapost.web.id"
    },
    "publishingPrinciples": `${getSiteOrigin()}/#about`
  };

  // JSON-LD BreadcrumbList Schema
  const breadcrumbElements = [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "Beranda",
      "item": `${getSiteOrigin()}/`
    }
  ];

  if (selectedArticle) {
    const articleCategory = selectedArticle.category || currentCategory || "Berita";
    breadcrumbElements.push({
      "@type": "ListItem",
      "position": 2,
      "name": articleCategory,
      "item": `${getSiteOrigin()}/?category=${encodeURIComponent(articleCategory)}`
    });
    breadcrumbElements.push({
      "@type": "ListItem",
      "position": 3,
      "name": selectedArticle.title,
      "item": helmetCanonical
    });
  } else if (currentCategory) {
    breadcrumbElements.push({
      "@type": "ListItem",
      "position": 2,
      "name": currentCategory,
      "item": `${getSiteOrigin()}/?category=${encodeURIComponent(currentCategory)}`
    });
  }

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": breadcrumbElements
  };

  // JSON-LD NewsArticle Schema (Conditional)
  const newsArticleSchema = selectedArticle ? {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": helmetCanonical
    },
    "headline": selectedArticle.title.substring(0, 110),
    "description": selectedArticle.seo?.description || selectedArticle.summary || selectedArticle.subTitle || "Berita terpercaya dari Majalengka Post.",
    "image": [helmetFullImage],
    "datePublished": (() => {
      if (!selectedArticle.date) return new Date().toISOString();
      try {
        const d = new Date(selectedArticle.date);
        return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
      } catch (e) {
        return new Date().toISOString();
      }
    })(),
    "dateModified": (() => {
      if (!selectedArticle.date) return new Date().toISOString();
      try {
        const d = new Date(selectedArticle.date);
        return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
      } catch (e) {
        return new Date().toISOString();
      }
    })(),
    "author": [{
      "@type": "Person",
      "name": selectedArticle.author || "Redaksi Majalengka Post",
      "url": `${getSiteOrigin()}/`
    }],
    "publisher": {
      "@type": "NewsMediaOrganization",
      "@id": `${getSiteOrigin()}/#organization`,
      "name": "Majalengka Post",
      "logo": {
        "@type": "ImageObject",
        "url": resolvedLogoUrl
      }
    },
    "keywords": selectedArticle.seo?.keywords || (Array.isArray(selectedArticle.tags) ? selectedArticle.tags.join(", ") : "") || "majalengka, berita",
    "articleBody": selectedArticle.content || "",
    "wordCount": selectedArticle.content ? selectedArticle.content.trim().split(/\s+/).length : 0,
    "isAccessibleForFree": "True"
  } : null;

  return (
    <div className={`min-h-screen ${fontFamily} bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200 pb-20 lg:pb-0`}>
      <Helmet>
        <title>{helmetTitle}</title>
        <meta name="description" content={helmetDesc} />
        <meta name="keywords" content={helmetKeywords} />
        <link rel="canonical" href={helmetCanonical} />

        {/* Open Graph / Facebook */}
        <meta property="og:type" content={selectedArticle ? "article" : "website"} />
        <meta property="og:site_name" content="Majalengka Post" />
        <meta property="og:title" content={helmetTitle} />
        <meta property="og:description" content={helmetDesc} />
        <meta property="og:image" content={selectedArticle?.coverImage || helmetFullImage} />
        <meta property="og:url" content={helmetCanonical} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={helmetTitle} />
        <meta name="twitter:description" content={helmetDesc} />
        <meta name="twitter:image" content={selectedArticle?.coverImage || helmetFullImage} />

        {/* Global Organization Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify(organizationSchema)}
        </script>

        {/* Global BreadcrumbList Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify(breadcrumbSchema)}
        </script>

        {/* Conditional NewsArticle Structured Data */}
        {newsArticleSchema && (
          <script type="application/ld+json">
            {JSON.stringify(newsArticleSchema)}
          </script>
        )}
      </Helmet>
      
      {/* Dynamic spacing wrapper based on Density Setting */}
      <div className={`flex flex-col flex-1 ${
        density === "compact" ? "gap-2" : density === "spacious" ? "gap-6" : "gap-4"
      }`}>
        
        {/* Header Nav Panel */}
        <HeaderNav
          currentCategory={currentCategory}
          onSelectCategory={(cat) => {
            setCurrentCategory(cat);
            setSelectedArticle(null); // Back to category listing
            setSearchQuery("");
          }}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            setSelectedArticle(null);
          }}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode(!darkMode)}
          activeRole={activeRole}
          onSelectRole={setActiveRole}
          onToggleAdmin={() => {
            if (isRedaksiUnlocked) {
              setIsAdminView(!isAdminView);
            } else {
              setShowUnlockModal(true);
            }
          }}
          isAdminView={isRedaksiUnlocked && isAdminView}
          isRedaksiUnlocked={isRedaksiUnlocked}
          onLockRedaksi={() => {
            setIsRedaksiUnlocked(false);
            setIsAdminView(false);
          }}
          onOpenUnlockModal={() => setShowUnlockModal(true)}
          breakingNewsList={activeBreakingNews}
          valasRates={valasRates}
        />

        {/* Float/Absolute Theme Settings trigger button */}
        <div className="fixed bottom-6 left-6 z-50">
          <button
            id="btn-toggle-theme-panel"
            onClick={() => setShowThemePanel(!showThemePanel)}
            className="flex items-center gap-1.5 bg-gray-900 hover:bg-gray-800 dark:bg-white dark:hover:bg-gray-100 text-white dark:text-gray-900 font-bold text-xs px-4 py-2.5 rounded-full shadow-2xl transition-all hover:scale-105"
          >
            <Palette className="w-4 h-4 text-red-500 animate-pulse" />
            <span>Tema & Branding</span>
          </button>
          
          {showThemePanel && (
            <div className="absolute bottom-14 left-0 w-80 bg-white dark:bg-gray-950 border border-gray-200 dark:border-gray-850 rounded-2xl shadow-2xl p-2 z-50 animate-fade-in">
              <div className="flex justify-between items-center px-3 py-1 border-b border-gray-100 dark:border-gray-850">
                <span className="text-xs font-bold text-gray-400">Branding Preset</span>
                <button onClick={() => setShowThemePanel(false)} className="text-xs text-gray-400 hover:text-black">✕</button>
              </div>
              <ThemeConfigurator
                currentTheme={currentTheme}
                onChangeTheme={setCurrentTheme}
                fontFamily={fontFamily}
                onChangeFont={setFontFamily}
                density={density}
                onChangeDensity={setDensity}
              />
            </div>
          )}
        </div>

        {/* 3. Main Stage Container */}
        <div className="flex-1 w-full animate-fade-in">
          {isRedaksiUnlocked && isAdminView ? (
            
            // CMS EDITORIAL DASHBOARD MODE (Only accessible to unlocked redaksi)
            <CMSDashboard
              articles={articles}
              banners={banners}
              activeRole={activeRole}
              mediaItems={mediaItems}
              notifications={notifications}
              onAddArticle={handleAddArticle}
              onUpdateArticle={handleUpdateArticle}
              onDeleteArticle={handleDeleteArticle}
              onAddBanner={handleAddBanner}
              onUpdateBanner={handleUpdateBanner}
              onDeleteBanner={handleDeleteBanner}
              valasRates={valasRates}
              onUpdateValasRates={setValasRates}
              onAddMedia={handleAddMedia}
              redaksiPin={redaksiPin}
              onUpdateRedaksiPin={handleUpdateRedaksiPin}
              companyProfiles={companyProfiles}
              onUpdateCompanyProfile={handleUpdateCompanyProfile}
            />

          ) : activeCompanyPage ? (

            // STATIS COMPANY PROFILE PAGES VIEW (Susunan Redaksi, Karir, Kontak, Iklan)
            <CompanyProfile
              activePage={activeCompanyPage}
              profiles={companyProfiles}
              onClose={() => {
                setActiveCompanyPage(null);
                window.location.hash = "";
              }}
              onPageChange={(page) => {
                window.location.hash = page;
              }}
            />

          ) : (

            // PUBLIC PORTAL MODE (For general readers and locked state)
            <PublicPortal
              articles={articles}
              banners={banners}
              onUpdateBanner={handleUpdateBanner}
              valasRates={valasRates}
              currentCategory={currentCategory}
              onSelectCategory={setCurrentCategory}
              searchQuery={searchQuery}
              selectedArticle={selectedArticle}
              onSelectArticle={setSelectedArticle}
              activePoll={activePoll}
              onVotePoll={handleVotePoll}
            />

          )}
        </div>

      </div>

      {/* Global Footer */}
      <Footer />

      {/* ================= EDITORIAL UNLOCK / GATE MODAL ================= */}
      {showUnlockModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-gray-150 dark:border-slate-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl relative animate-scale-up">
            <button
              onClick={() => {
                setShowUnlockModal(false);
                setUnlockError("");
                setUnlockPassword("");
              }}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
            >
              ✕
            </button>

            <div className="text-center mb-6">
              <div className="mx-auto w-12 h-12 bg-red-100 dark:bg-red-950/50 rounded-full flex items-center justify-center text-red-600 mb-3">
                <KeyRound className="w-6 h-6" />
              </div>
              <h3 className="font-black text-base text-gray-900 dark:text-white uppercase tracking-wider">Otorisasi Redaksi</h3>
              <p className="text-xs text-gray-400 mt-1">Pembaca umum hanya dapat membaca berita. Masukkan kata sandi tim redaksi untuk mengaktifkan portal editor CMS.</p>
            </div>

            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Kata Sandi Redaksi</label>
                <input
                  type="password"
                  placeholder="Ketik kata sandi..."
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  className="w-full bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 text-gray-800 dark:text-gray-100"
                  autoFocus
                />
              </div>

              {unlockError && (
                <p className="text-red-500 font-bold text-[10px] text-center uppercase tracking-wider">{unlockError}</p>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase tracking-widest rounded-xl shadow-lg transition-all hover:shadow-red-600/20"
              >
                Buka Akses Redaksi
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================= FIXED BOTTOM NAVIGATION (MOBILE/TABLET ONLY) ================= */}
      <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 z-40 lg:hidden px-2 py-2 shadow-[0_-4px_12px_rgba(0,0,0,0.05)] flex items-center justify-around">
        {/* Tab: Beranda */}
        <button
          onClick={() => {
            setActiveBottomTab("beranda");
            setSelectedArticle(null);
            setCurrentCategory("");
            setSearchQuery("");
            setIsAdminView(false);
            setShowCategoryModal(false);
            setShowProfileModal(false);
          }}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all duration-200 gap-1 min-h-[48px] min-w-[54px] ${
            activeBottomTab === "beranda" && !showCategoryModal && !showProfileModal
              ? "text-red-600 dark:text-red-500 font-extrabold scale-105"
              : "text-slate-400 dark:text-slate-500 font-bold hover:text-slate-700"
          }`}
        >
          <Home className="w-5 h-5 shrink-0" />
          <span className="text-[9px] uppercase tracking-wider">Beranda</span>
        </button>

        {/* Tab: Berita */}
        <button
          onClick={() => {
            setActiveBottomTab("berita");
            setSelectedArticle(null);
            setCurrentCategory("");
            setIsAdminView(false);
            setShowCategoryModal(false);
            setShowProfileModal(false);
            // Quick scroll to news cards list
            const element = document.querySelector("main");
            if (element) {
              element.scrollIntoView({ behavior: "smooth" });
            }
          }}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all duration-200 gap-1 min-h-[48px] min-w-[54px] ${
            activeBottomTab === "berita" && !showCategoryModal && !showProfileModal
              ? "text-red-600 dark:text-red-500 font-extrabold scale-105"
              : "text-slate-400 dark:text-slate-500 font-bold hover:text-slate-700"
          }`}
        >
          <Newspaper className="w-5 h-5 shrink-0" />
          <span className="text-[9px] uppercase tracking-wider">Berita</span>
        </button>

        {/* Tab: Video */}
        <button
          onClick={() => {
            setActiveBottomTab("video");
            setSelectedArticle(null);
            setCurrentCategory("Video");
            setIsAdminView(false);
            setShowCategoryModal(false);
            setShowProfileModal(false);
          }}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all duration-200 gap-1 min-h-[48px] min-w-[54px] ${
            activeBottomTab === "video" && !showCategoryModal && !showProfileModal
              ? "text-red-600 dark:text-red-500 font-extrabold scale-105"
              : "text-slate-400 dark:text-slate-500 font-bold hover:text-slate-700"
          }`}
        >
          <Video className="w-5 h-5 shrink-0" />
          <span className="text-[9px] uppercase tracking-wider">Video</span>
        </button>

        {/* Tab: Kategori */}
        <button
          onClick={() => {
            setShowCategoryModal(true);
            setShowProfileModal(false);
          }}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all duration-200 gap-1 min-h-[48px] min-w-[54px] ${
            showCategoryModal
              ? "text-red-600 dark:text-red-500 font-extrabold scale-105"
              : "text-slate-400 dark:text-slate-500 font-bold hover:text-slate-700"
          }`}
        >
          <Layers className="w-5 h-5 shrink-0" />
          <span className="text-[9px] uppercase tracking-wider">Kategori</span>
        </button>
      </div>

      {/* ================= CATEGORY SELECTION SLIDE-UP BOTTOM SHEET ================= */}
      {showCategoryModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 lg:hidden flex items-end justify-center animate-fade-in" onClick={() => setShowCategoryModal(false)}>
          <div 
            className="bg-white dark:bg-slate-900 rounded-t-3xl p-5 w-full max-h-[85vh] overflow-y-auto shadow-2xl relative transition-transform duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header notch line */}
            <div className="mx-auto w-12 h-1.5 bg-gray-300 dark:bg-gray-700 rounded-full mb-4 cursor-pointer" onClick={() => setShowCategoryModal(false)} />
            
            <div className="flex items-center justify-between mb-5 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-black text-sm text-slate-800 dark:text-white uppercase tracking-wider">Pilih Kategori Berita</h3>
              <button 
                onClick={() => setShowCategoryModal(false)}
                className="text-xs font-bold text-gray-400 hover:text-black dark:hover:text-white"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 pb-8">
              {/* All Categories Option */}
              <button
                onClick={() => {
                  setCurrentCategory("");
                  setSelectedArticle(null);
                  setActiveBottomTab("beranda");
                  setShowCategoryModal(false);
                }}
                className={`py-3.5 px-4 text-xs font-black uppercase tracking-wider rounded-2xl text-center transition-all border ${
                  currentCategory === ""
                    ? "bg-red-600 text-white border-red-600 shadow-lg shadow-red-500/25"
                    : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-100 dark:border-slate-850 hover:bg-slate-100"
                }`}
              >
                Semua Berita
              </button>

              {/* Special Video category option */}
              <button
                onClick={() => {
                  setCurrentCategory("Video");
                  setSelectedArticle(null);
                  setActiveBottomTab("video");
                  setShowCategoryModal(false);
                }}
                className={`py-3.5 px-4 text-xs font-black uppercase tracking-wider rounded-2xl text-center transition-all border ${
                  currentCategory === "Video"
                    ? "bg-red-600 text-white border-red-600 shadow-lg shadow-red-500/25"
                    : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-100 dark:border-slate-850 hover:bg-slate-100"
                }`}
              >
                Liputan Video
              </button>

              {/* General categories map */}
              {["Nasional", "Politik", "Daerah", "Ekonomi", "Teknologi", "Kesehatan", "Olahraga", "Hiburan", "Lifestyle", "Religi", "Budaya", "Opini"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setCurrentCategory(cat);
                    setSelectedArticle(null);
                    setActiveBottomTab("berita");
                    setShowCategoryModal(false);
                  }}
                  className={`py-3.5 px-4 text-xs font-black uppercase tracking-wider rounded-2xl text-center transition-all border ${
                    currentCategory === cat
                      ? "bg-red-600 text-white border-red-600 shadow-lg shadow-red-500/25"
                      : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-100 dark:border-slate-850 hover:bg-slate-100"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= PROFILE & SETTINGS SLIDE-UP BOTTOM SHEET ================= */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 lg:hidden flex items-end justify-center animate-fade-in" onClick={() => setShowProfileModal(false)}>
          <div 
            className="bg-white dark:bg-slate-900 rounded-t-3xl p-5 w-full max-h-[85vh] overflow-y-auto shadow-2xl relative transition-transform duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header notch line */}
            <div className="mx-auto w-12 h-1.5 bg-gray-300 dark:bg-gray-700 rounded-full mb-4 cursor-pointer" onClick={() => setShowProfileModal(false)} />

            <div className="flex items-center justify-between mb-5 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-black text-sm text-slate-800 dark:text-white uppercase tracking-wider">Profil & Pengaturan Portal</h3>
              <button 
                onClick={() => setShowProfileModal(false)}
                className="text-xs font-bold text-gray-400 hover:text-black dark:hover:text-white"
              >
                Tutup
              </button>
            </div>

            <div className="space-y-5 pb-10">
              {/* App Info Card */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-100 dark:border-slate-850 flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950 flex items-center justify-center text-red-600 font-bold text-lg shrink-0">
                  MP
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">Majalengka Post</h4>
                  <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">Mobile App Version 2.4.0</p>
                </div>
              </div>

              {/* Utility Row: Dark Mode */}
              <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-100 dark:border-slate-850">
                <div className="flex items-center gap-2">
                  {darkMode ? <Moon className="w-4 h-4 text-amber-500" /> : <Sun className="w-4 h-4 text-yellow-500" />}
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Mode Gelap (Dark Mode)</span>
                </div>
                <button
                  onClick={() => setDarkMode(!darkMode)}
                  className={`w-11 h-6 rounded-full transition-colors relative focus:outline-none ${
                    darkMode ? "bg-red-600" : "bg-gray-300"
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${darkMode ? "right-1" : "left-1"}`} />
                </button>
              </div>

              {/* Utility Row: Themes Presets */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-850">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2.5">Preset Warna Redaksi</span>
                <div className="grid grid-cols-4 gap-2">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      onClick={() => setCurrentTheme(preset)}
                      className={`py-2 px-1 rounded-lg text-[9px] font-bold text-center transition-all truncate border ${
                        currentTheme.name === preset.name
                          ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-red-500 shadow-xs"
                          : "bg-transparent text-slate-500 border-transparent hover:bg-white/5"
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full mx-auto mb-1 border border-black/10" style={{ backgroundColor: preset.primary }} />
                      <span className="truncate block">{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Utility Row: Supabase Status (Mobile/Tablet) */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-850">
                <div className="flex items-center justify-between mb-2">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest">Supabase Cloud Sync</span>
                  {supabaseStatus === "success" && <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />}
                  {supabaseStatus === "syncing" && <RefreshCw className="w-3 h-3 text-amber-500 animate-spin" />}
                  {supabaseStatus === "missing_tables" && <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />}
                  {supabaseStatus === "error" && <span className="h-2 w-2 rounded-full bg-red-500" />}
                </div>

                {supabaseStatus === "unconfigured" && (
                  <p className="text-[10px] text-slate-500">Database belum dikonfigurasi (.env.example).</p>
                )}

                {supabaseStatus === "syncing" && (
                  <p className="text-[10px] text-slate-500">Menghubungkan ke database Supabase...</p>
                )}

                {supabaseStatus === "success" && (
                  <div className="space-y-2">
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Terhubung & Sinkron Realtime</p>
                    <button
                      onClick={handleForceSync}
                      className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-wider rounded-lg transition-all"
                    >
                      Paksa Sinkron Sekarang
                    </button>
                  </div>
                )}

                {supabaseStatus === "missing_tables" && (
                  <div className="space-y-2">
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold leading-tight">Database Terhubung, Tabel Belum Ada</p>
                    <button
                      onClick={() => {
                        setShowProfileModal(false);
                        setShowSqlModal(true);
                      }}
                      className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] uppercase tracking-wider rounded-lg transition-all"
                    >
                      Tampilkan Query SQL Setup
                    </button>
                  </div>
                )}

                {supabaseStatus === "error" && (
                  <div className="space-y-2">
                    <p className="text-[10px] text-red-500 font-bold truncate">{supabaseErrorMsg || "Gagal Terhubung"}</p>
                    <button
                      onClick={handleForceSync}
                      className="w-full py-2 bg-slate-900 text-white font-bold text-[10px] uppercase tracking-wider rounded-lg transition-all"
                    >
                      Coba Hubungkan Ulang
                    </button>
                  </div>
                )}
              </div>

              {/* Utility Row: Editorial Access Gate */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-850">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2.5">Otorisasi Tim Redaksi (CMS)</span>
                {isRedaksiUnlocked ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-800 dark:text-slate-200">
                      <span>Status: <strong className="text-emerald-500">Unlocked (Redaktur)</strong></span>
                      <span className="font-mono bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 px-2 py-0.5 rounded text-[9px] font-bold">PIN: {redaksiPin}</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setIsAdminView(!isAdminView);
                          setShowProfileModal(false);
                        }}
                        className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-[11px] uppercase tracking-wider rounded-xl transition-all"
                      >
                        {isAdminView ? "Lihat Portal Publik" : "Masuk Dashboard CMS"}
                      </button>
                      <button
                        onClick={() => {
                          setIsRedaksiUnlocked(false);
                          setIsAdminView(false);
                        }}
                        className="py-3 px-4 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold text-[11px] uppercase tracking-wider rounded-xl transition-all"
                      >
                        Lock
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-[10px] text-slate-400 leading-normal mb-3">Gunakan PIN tim redaksi untuk membuka dashboard pengelola CMS, kelola berita, tata letak iklan, dll.</p>
                    <button
                      onClick={() => {
                        setShowUnlockModal(true);
                        setShowProfileModal(false);
                      }}
                      className="w-full py-3 bg-slate-900 dark:bg-slate-800 text-white font-extrabold text-[11px] uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5 text-red-500" />
                      <span>Masuk Otorisasi Redaksi</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUPABASE CLOUD STATUS FLOAT (DESKTOP ONLY) ================= */}
      <div className="fixed bottom-6 right-6 z-50 hidden lg:flex flex-col items-end gap-2 text-left">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-4 w-72 max-w-xs animate-fade-in text-slate-850 dark:text-slate-100">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2 mb-2">
            <div className="flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="font-black text-xs uppercase tracking-wider text-slate-800 dark:text-white">Supabase Cloud</span>
            </div>
            {supabaseStatus === "success" && (
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
            )}
            {supabaseStatus === "syncing" && (
              <RefreshCw className="w-3.5 h-3.5 text-amber-500 animate-spin shrink-0" />
            )}
            {supabaseStatus === "missing_tables" && (
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
              </span>
            )}
            {supabaseStatus === "error" && (
              <span className="flex h-2.5 w-2.5 relative">
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
              </span>
            )}
          </div>

          <div className="space-y-2">
            {supabaseStatus === "unconfigured" && (
              <div>
                <p className="text-[10px] text-slate-400 leading-relaxed mb-2">Kunci API Supabase belum terdeteksi. Konfigurasikan file env Anda.</p>
                <div className="text-[9px] bg-red-50/50 dark:bg-red-950/20 text-red-600 dark:text-red-400 p-1.5 rounded-lg border border-red-100/50 dark:border-red-950/50 font-bold">Unconfigured</div>
              </div>
            )}

            {supabaseStatus === "syncing" && (
              <p className="text-[10px] text-slate-400 leading-relaxed">Menghubungi dan memuat data terbaru dari server Supabase...</p>
            )}

            {supabaseStatus === "success" && (
              <div>
                <p className="text-[10px] text-slate-400 leading-relaxed mb-2">Tersambung! Seluruh data artikel, iklan, media, dan polling tersinkronisasi otomatis secara realtime.</p>
                <div className="flex gap-1.5">
                  <button
                    onClick={handleForceSync}
                    className="flex-1 py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider rounded-lg border border-emerald-100/50 dark:border-emerald-900/50 transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Sync Sekarang</span>
                  </button>
                </div>
              </div>
            )}

            {supabaseStatus === "missing_tables" && (
              <div>
                <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold mb-1 leading-normal">Tabel Database Belum Ada!</p>
                <p className="text-[9px] text-slate-400 leading-normal mb-2 font-medium">Server terhubung, tetapi Anda perlu membuat struktur tabel PostgreSQL di SQL Editor Supabase Anda.</p>
                <button
                  onClick={() => setShowSqlModal(true)}
                  className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black uppercase tracking-wider rounded-lg shadow-sm transition-all flex items-center justify-center gap-1 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Lihat Kode SQL Setup</span>
                </button>
              </div>
            )}

            {supabaseStatus === "error" && (
              <div>
                <p className="text-[10px] text-red-500 font-bold mb-1">Gagal Terhubung</p>
                <p className="text-[9px] text-slate-400 leading-normal mb-2 truncate" title={supabaseErrorMsg}>{supabaseErrorMsg || "Periksa koneksi internet atau kredensial env Anda."}</p>
                <button
                  onClick={handleForceSync}
                  className="w-full py-1.5 bg-red-600 hover:bg-red-700 text-white text-[10px] font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer"
                >
                  Coba Hubungkan Ulang
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= SUPABASE SQL SETUP DIALOG MODAL ================= */}
      {showSqlModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-3xl p-6 max-w-2xl w-full shadow-2xl relative animate-scale-up text-left">
            <button
              onClick={() => {
                setShowSqlModal(false);
                setSqlCopied(false);
              }}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer text-lg font-bold p-1"
            >
              ✕
            </button>

            <div className="mb-4">
              <div className="flex items-center gap-2 mb-1.5">
                <Database className="w-5 h-5 text-amber-500" />
                <h3 className="font-black text-sm text-gray-900 dark:text-white uppercase tracking-wider">Setup Tabel PostgreSQL Supabase</h3>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal font-medium">
                Supabase Anda terhubung dengan sukses! Sekarang, copy script SQL di bawah ini, buka dashboard Supabase Anda, masuk ke menu <strong className="text-slate-800 dark:text-white">SQL Editor</strong>, paste kode ini, lalu klik <strong className="text-slate-800 dark:text-white">Run</strong> untuk membuat tabel secara otomatis.
              </p>
            </div>

            <div className="relative bg-slate-950 rounded-2xl p-4 overflow-hidden border border-slate-800">
              <pre className="text-[10px] font-mono text-slate-300 max-h-60 overflow-y-auto leading-relaxed select-all scrollbar-thin">
                {SUPABASE_SQL_SCHEMA}
              </pre>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
                  setSqlCopied(true);
                  setTimeout(() => setSqlCopied(false), 2000);
                }}
                className="absolute top-3 right-3 py-1.5 px-3 bg-white/10 hover:bg-white/20 active:bg-white/30 text-white rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {sqlCopied ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Disalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Kode SQL</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-5 flex justify-between items-center">
              <a 
                href="https://supabase.com" 
                target="_blank" 
                referrerPolicy="no-referrer"
                rel="noreferrer"
                className="text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-500 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Buka Supabase Dashboard</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                onClick={() => {
                  setShowSqlModal(false);
                  setSqlCopied(false);
                }}
                className="py-2.5 px-5 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-black text-[10px] uppercase tracking-wider rounded-xl transition-all cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

