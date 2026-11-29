(function () {
  const listEl = document.getElementById("collection-list");
  const statusEl = document.getElementById("status");
  const modal = document.getElementById("detail-modal");
  const mainImg = document.getElementById("detail-main-img");
  const thumbsEl = document.getElementById("detail-thumbs");
  const titleEl = document.getElementById("detail-title");
  const descEl = document.getElementById("detail-desc");
  const affiliateEl = document.getElementById("detail-affiliate");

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

  function render(data) {
    const view = Store.publicView(data);
    if (!view.collections.length) {
      listEl.innerHTML =
        '<div class="empty-state">No collections published yet.</div>';
      return;
    }

    listEl.innerHTML = view.collections
      .map((col, index) => {
        const count = col.products.length;
        const openClass = index === 0 ? "is-open" : "";
        const products = col.products
          .map(
            (p) => `
            <article class="product-card" data-product-id="${p.id}" tabindex="0" role="button">
              <h3 class="product-card__title">${escapeHtml(p.title)}</h3>
              <div class="product-card__thumb${p.thumbnail ? "" : " product-card__thumb--empty"}">
                ${
                  p.thumbnail
                    ? `<img src="${assetUrl(p.thumbnail)}" alt="${escapeHtml(p.title)}" loading="lazy" />`
                    : `<img src="${assetUrl("assets/brand/placeholder.svg")}" alt="" loading="lazy" />`
                }
              </div>
              <a class="product-card__link" href="${escapeAttr(p.affiliateUrl)}" target="_blank" rel="noopener noreferrer sponsored" data-affiliate>
                ${escapeHtml((window.__SITE_COPY__ || SiteCopy.DEFAULT_COPY).tileAffiliateCta || "Buy Now")}
              </a>
            </article>`
          )
          .join("");

        return `
          <section class="collection ${openClass}" data-collection-id="${col.id}">
            <button class="collection__toggle" type="button" aria-expanded="${index === 0}">
              <span>
                <h3 class="collection__title">${escapeHtml(col.title)}</h3>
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

    // Wire product lookup
    const productMap = new Map();
    view.collections.forEach((c) =>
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

  modal.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeDetail);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("is-open")) {
      closeDetail();
    }
  });

  Promise.all([SiteCopy.loadCopy(), Store.loadStore()])
    .then(([copy, data]) => {
      SiteCopy.applyCopy(copy);
      render(data);
    })
    .catch((err) => {
      console.error(err);
      showStatus(
        "Could not load collections. Check that data/collections.json is deployed.",
        "error"
      );
    });
})();
