(function () {
  const listEl = document.getElementById("collection-list");
  const statusEl = document.getElementById("status");
  const searchInput = document.getElementById("collection-search-input");
  const modal = document.getElementById("detail-modal");
  const mainImg = document.getElementById("detail-main-img");
  const thumbsEl = document.getElementById("detail-thumbs");
  const titleEl = document.getElementById("detail-title");
  const descEl = document.getElementById("detail-desc");
  const affiliateEl = document.getElementById("detail-affiliate");

  let catalog = { collections: [] };
  let activeQuery = "";
  let deepLinkHandled = false;
  let deepLinkProductId = "";
  let deepLinkCollectionId = "";

  function readDeepLink() {
    const params = new URLSearchParams(window.location.search);
    let product = (params.get("product") || "").trim();
    let collection = (params.get("collection") || "").trim();

    const hash = window.location.hash.replace(/^#/, "");
    if (hash && !product && !collection) {
      const hashParams = new URLSearchParams(hash.includes("=") ? hash : "");
      product = (hashParams.get("product") || "").trim();
      collection = (hashParams.get("collection") || "").trim();

      const pathMatch = hash.match(/^(product|collection)\/(.+)$/i);
      if (pathMatch) {
        const value = decodeURIComponent(pathMatch[2]).trim();
        if (pathMatch[1].toLowerCase() === "product") product = value;
        else collection = value;
      }
    }

    return { product, collection };
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === "function") {
      return window.CSS.escape(value);
    }
    return String(value).replace(/["\\]/g, "\\$&");
  }

  function scrollCollectionIntoView(section) {
    const header = document.querySelector(".site-header");
    const offset = (header ? header.getBoundingClientRect().height : 0) + 12;
    const top = section.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
  }

  function applyDeepLink() {
    const link = readDeepLink();
    if (!link.product && !link.collection) return;

    const visible = Store.publicView(catalog).collections;
    let collection = null;
    let product = null;

    if (link.product) {
      for (const col of visible) {
        const match = col.products.find((p) => p.id === link.product);
        if (match) {
          collection = col;
          product = match;
          break;
        }
      }
    }

    if (!collection && link.collection) {
      collection = visible.find((col) => col.id === link.collection) || null;
    }

    if (!collection) return;

    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }

    deepLinkCollectionId = collection.id;
    deepLinkProductId = product ? product.id : "";

    const section = listEl.querySelector(
      `.collection[data-collection-id="${cssEscape(collection.id)}"]`
    );
    if (!section) return;

    const toggle = section.querySelector(".collection__toggle");
    if (toggle) openCollection(toggle, true);
    section.classList.add("is-deep-link");

    if (product) {
      const card = section.querySelector(
        `.product-card[data-product-id="${cssEscape(product.id)}"]`
      );
      if (card) card.classList.add("is-deep-link");
    }

    const reveal = () => scrollCollectionIntoView(section);
    reveal();
    requestAnimationFrame(reveal);
    setTimeout(reveal, 400);
    window.addEventListener("load", reveal, { once: true });

    if (product) openDetail(product);
  }

  function showStatus(message, type) {
    statusEl.textContent = message;
    statusEl.className = `status-banner ${type || ""}`;
    statusEl.classList.remove("hidden");
  }

  function openCollection(btn, force) {
    const item = btn.closest(".collection");
    const open = force ?? !item.classList.contains("is-open");
    item.classList.toggle("is-open", open);
    btn.setAttribute("aria-expanded", String(open));
  }

  function openDetail(product) {
    const gallery = [
      product.thumbnail,
      ...(product.images || []),
    ].filter(Boolean);
    const unique = [...new Set(gallery)];
    const photos = unique.length ? unique : ["assets/brand/placeholder.svg"];

    const copy = window.__SITE_COPY__ || SiteCopy.DEFAULT_COPY;
    titleEl.textContent = product.title;
    descEl.textContent =
      product.description || copy.detailNoDescription || "No description yet.";
    affiliateEl.href = product.affiliateUrl || "#";
    affiliateEl.style.display = product.affiliateUrl ? "" : "none";
    if (copy.detailAffiliateCta) {
      affiliateEl.textContent = copy.detailAffiliateCta;
    }

    let active = 0;
    function renderGallery() {
      const src = assetUrl(photos[active]);
      mainImg.src = src;
      mainImg.alt = product.title;
      thumbsEl.innerHTML = photos
        .map(
          (srcPath, i) => `
          <button type="button" class="${i === active ? "is-active" : ""}" data-idx="${i}" aria-label="Photo ${i + 1}">
            <img src="${assetUrl(srcPath)}" alt="" />
          </button>`
        )
        .join("");
    }

    renderGallery();
    thumbsEl.onclick = (e) => {
      const btn = e.target.closest("button[data-idx]");
      if (!btn) return;
      active = Number(btn.dataset.idx);
      renderGallery();
    };

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeDetail() {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/'/g, "&#39;");
  }

  function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function highlightText(text, query) {
    const safe = escapeHtml(text);
    const q = String(query || "").trim();
    if (!q) return safe;
    const re = new RegExp(`(${escapeRegExp(q)})`, "ig");
    return safe.replace(re, '<mark class="search-hit">$1</mark>');
  }

  function matchesQuery(text, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return false;
    return String(text || "").toLowerCase().includes(q);
  }

  function rankCollections(collections, query) {
    const q = String(query || "").trim();
    if (!q) {
      return collections.map((col) => ({
        ...col,
        products: [...col.products],
        collectionMatch: false,
        matchCount: 0,
      }));
    }

    return collections
      .map((col) => {
        const collectionMatch = matchesQuery(col.title, q);
        const scoredProducts = col.products
          .map((p) => ({
            ...p,
            productMatch: matchesQuery(p.title, q),
          }))
          .sort((a, b) => Number(b.productMatch) - Number(a.productMatch));

        const matchingProducts = scoredProducts.filter((p) => p.productMatch);
        const matchCount =
          Number(collectionMatch) + matchingProducts.length;

        return {
          ...col,
          products: scoredProducts,
          collectionMatch,
          matchCount,
          matchingProductCount: matchingProducts.length,
        };
      })
      .filter((col) => col.matchCount > 0)
      .sort((a, b) => {
        if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
        if (Number(b.collectionMatch) !== Number(a.collectionMatch)) {
          return Number(b.collectionMatch) - Number(a.collectionMatch);
        }
        return (a.order ?? 0) - (b.order ?? 0);
      });
  }

  function render(query = activeQuery) {
    activeQuery = query;
    const base = Store.publicView(catalog);
    const collections = rankCollections(base.collections, query);
    const searching = Boolean(String(query || "").trim());

    if (!base.collections.length) {
      listEl.innerHTML =
        '<div class="empty-state">No collections published yet.</div>';
      return;
    }

    if (searching && !collections.length) {
      listEl.innerHTML =
        '<div class="empty-state">No collections or products match that search.</div>';
      return;
    }

    const copy = window.__SITE_COPY__ || SiteCopy.DEFAULT_COPY;

    listEl.innerHTML = collections
      .map((col, index) => {
        const count = col.products.length;
        const forceOpen =
          searching || index === 0 || col.id === deepLinkCollectionId;
        const colClass = [
          "collection",
          forceOpen ? "is-open" : "",
          col.collectionMatch ? "is-search-match" : "",
          col.id === deepLinkCollectionId ? "is-deep-link" : "",
        ]
          .filter(Boolean)
          .join(" ");

        const products = col.products
          .map((p) => {
            const cardClass = [
              "product-card",
              p.productMatch ? "is-search-match" : "",
              p.id === deepLinkProductId ? "is-deep-link" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return `
            <article class="${cardClass}" data-product-id="${p.id}" tabindex="0" role="button">
              <h3 class="product-card__title">${highlightText(p.title, query)}</h3>
              <div class="product-card__thumb${p.thumbnail ? "" : " product-card__thumb--empty"}">
                ${
                  p.thumbnail
                    ? `<img src="${assetUrl(p.thumbnail)}" alt="${escapeHtml(p.title)}" loading="lazy" />`
                    : `<img src="${assetUrl("assets/brand/placeholder.svg")}" alt="" loading="lazy" />`
                }
              </div>
              <a class="product-card__link" href="${escapeAttr(p.affiliateUrl)}" target="_blank" rel="noopener noreferrer sponsored" data-affiliate>
                ${escapeHtml(copy.tileAffiliateCta || "Buy Now")}
              </a>
            </article>`;
          })
          .join("");

        return `
          <section class="${colClass}" data-collection-id="${col.id}">
            <button class="collection__toggle" type="button" aria-expanded="${forceOpen}">
              <span>
                <h3 class="collection__title">${highlightText(col.title, query)}</h3>
                <span class="collection__meta">${count} product${count === 1 ? "" : "s"}</span>
              </span>
              <span class="collection__chevron" aria-hidden="true">▾</span>
            </button>
            <div class="collection__panel">
              <div class="collection__panel-inner">
                <div class="product-grid">
                  ${products || '<p class="empty-state">No products in this collection.</p>'}
                </div>
              </div>
            </div>
          </section>`;
      })
      .join("");

    const productMap = new Map();
    collections.forEach((c) =>
      c.products.forEach((p) => productMap.set(p.id, p))
    );

    listEl.querySelectorAll(".collection__toggle").forEach((btn) => {
      btn.addEventListener("click", () => openCollection(btn));
    });

    listEl.querySelectorAll(".product-card").forEach((card) => {
      const open = () => {
        const product = productMap.get(card.dataset.productId);
        if (product) openDetail(product);
      };
      card.addEventListener("click", (e) => {
        if (e.target.closest("[data-affiliate]")) {
          e.stopPropagation();
          return;
        }
        open();
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
  }

  modal.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeDetail);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("is-open")) {
      closeDetail();
    }
  });

  let searchTimer = null;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      render(searchInput.value);
    }, 120);
  });

  Promise.all([SiteCopy.loadCopy(), Store.loadStore()])
    .then(([copy, data]) => {
      SiteCopy.applyCopy(copy);
      catalog = data;
      render("");
      if (!deepLinkHandled) {
        deepLinkHandled = true;
        applyDeepLink();
      }
    })
    .catch((err) => {
      console.error(err);
      showStatus(
        "Could not load collections. Check that data/collections.json is deployed.",
        "error"
      );
    });
})();
