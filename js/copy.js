/** Landing page copy loader / defaults */
(function (global) {
  const DEFAULT_COPY = {
    documentTitle: "Caprio Collections",
    metaDescription:
      "Curated affiliate collections from Caprio — browse products by collection.",
    navBrand: "Caprio Collections",
    navBrowse: "Browse",
    heroBrand: "Caprio Collections",
    heroLede:
      "Handpicked products grouped into collections — open a set, explore the tiles, and shop through trusted affiliate links.",
    heroCta: "Browse collections",
    sectionKicker: "Collections",
    sectionTitle: "Explore by set",
    footerText: "© Caprio Collections. Affiliate links may earn a commission.",
    tileAffiliateCta: "Buy Now",
    searchPlaceholder: "Search collections & products",
    heroImage: "",
    favicon: "",
    logoImage: "",
    logoSource: "",
    logoMode: "text",
    detailAffiliateCta: "Shop this pick",
    detailNoDescription: "No description yet.",
  };

  const LOGO_MODES = ["text", "image", "image-text"];

  const FIELD_META = [
    { key: "documentTitle", label: "Browser tab title", type: "text" },
    { key: "metaDescription", label: "Meta description", type: "textarea" },
    { key: "navBrand", label: "Navbar brand", type: "text" },
    { key: "navBrowse", label: "Navbar browse link", type: "text" },
    { key: "heroBrand", label: "Hero headline", type: "text" },
    { key: "heroLede", label: "Hero supporting text", type: "textarea" },
    { key: "heroCta", label: "Hero button", type: "text" },
    { key: "sectionKicker", label: "Collections kicker", type: "text" },
    { key: "sectionTitle", label: "Collections section title", type: "text" },
    { key: "searchPlaceholder", label: "Search placeholder", type: "text" },
    { key: "tileAffiliateCta", label: "Product tile button", type: "text" },
    { key: "footerText", label: "Footer text", type: "textarea" },
    { key: "detailAffiliateCta", label: "Product detail button", type: "text" },
    {
      key: "detailNoDescription",
      label: "Fallback when a product has no description",
      type: "text",
    },
  ];

  function normalize(raw) {
    const next = { ...DEFAULT_COPY };
    if (raw && typeof raw === "object") {
      FIELD_META.forEach(({ key }) => {
        if (typeof raw[key] === "string") next[key] = raw[key];
      });
      if (typeof raw.heroImage === "string") next.heroImage = raw.heroImage;
      if (typeof raw.favicon === "string") next.favicon = raw.favicon;
      if (typeof raw.logoImage === "string") next.logoImage = raw.logoImage;
      if (typeof raw.logoSource === "string") next.logoSource = raw.logoSource;
      if (LOGO_MODES.includes(raw.logoMode)) next.logoMode = raw.logoMode;
    }
    return next;
  }

  async function loadCopy() {
    const url = assetUrl(SITE.copyPath);
    try {
      const res = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return normalize(null);
      return normalize(await res.json());
    } catch (_) {
      return normalize(null);
    }
  }

  function applyCopy(copy) {
    document.title = copy.documentTitle || DEFAULT_COPY.documentTitle;

    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", copy.metaDescription || "");

    document.querySelectorAll("[data-copy]").forEach((el) => {
      const key = el.getAttribute("data-copy");
      if (!key || !(key in copy)) return;
      // Brand text is applied via applyBrand so image/text modes stay in sync
      if (key === "navBrand" && el.closest("[data-site-brand]")) return;
      el.textContent = copy[key];
    });

    document.querySelectorAll("[data-copy-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-copy-placeholder");
      if (!key || !(key in copy)) return;
      el.setAttribute("placeholder", copy[key]);
    });

    const hero = document.querySelector("section.hero");
    if (hero && copy.heroBrand) {
      hero.setAttribute("aria-label", copy.heroBrand);
    }

    document.querySelectorAll("[data-hero-media]").forEach((el) => {
      applyHeroMedia(el, copy.heroImage);
    });
    if (hero) {
      hero.classList.toggle("has-custom-hero", Boolean(copy.heroImage));
    }

    applyFavicon(copy.favicon);
    applyBrand(copy);

    global.__SITE_COPY__ = copy;
  }

  function applyHeroMedia(el, heroImage, resolvedUrl) {
    const overlay =
      "linear-gradient(180deg, rgba(21, 32, 28, 0.15) 0%, rgba(21, 32, 28, 0.72) 100%)";
    const fallback = `${SITE.base}/assets/brand/hero-bg.svg?v=5`;
    const imageUrl =
      resolvedUrl || (heroImage ? assetUrl(heroImage) : fallback);
    el.style.backgroundImage = `${overlay}, url("${imageUrl}")`;
    el.style.backgroundPosition = "center center";
    el.style.backgroundSize = "cover";
    el.style.backgroundRepeat = "no-repeat";
  }

  function applyFavicon(faviconPath, resolvedUrl) {
    const href =
      resolvedUrl || (faviconPath ? assetUrl(faviconPath) : "");
    let link = document.querySelector('link[rel="icon"]');
    if (!href) {
      if (link) link.remove();
      return;
    }
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    const isPng = /\.png($|\?)/i.test(href) || href.startsWith("blob:");
    link.type = isPng ? "image/png" : "image/jpeg";
    link.href = href;
  }

  function applyBrand(copy, resolvedLogoUrl) {
    const mode = LOGO_MODES.includes(copy.logoMode) ? copy.logoMode : "text";
    const logoSrc =
      resolvedLogoUrl ||
      (copy.logoImage ? assetUrl(copy.logoImage) : "");
    const canShowImage =
      Boolean(logoSrc) && (mode === "image" || mode === "image-text");
    const showText = mode === "text" || mode === "image-text" || !canShowImage;
    const effectiveMode = canShowImage
      ? showText
        ? "image-text"
        : "image"
      : "text";

    document.querySelectorAll("[data-site-brand]").forEach((el) => {
      el.dataset.logoMode = effectiveMode;
      const img = el.querySelector("[data-brand-logo]");
      const text = el.querySelector("[data-brand-text]");
      if (img) {
        if (canShowImage) {
          img.src = logoSrc;
          img.alt = copy.navBrand || "Logo";
          img.hidden = false;
        } else {
          img.removeAttribute("src");
          img.alt = "";
          img.hidden = true;
        }
      }
      if (text) {
        if (document.activeElement !== text) {
          text.textContent = copy.navBrand || "";
        }
        text.hidden = !showText;
      }
    });
  }

  global.SiteCopy = {
    DEFAULT_COPY,
    FIELD_META,
    LOGO_MODES,
    normalize,
    loadCopy,
    applyCopy,
    applyHeroMedia,
    applyFavicon,
    applyBrand,
  };
})(window);
