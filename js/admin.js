(function () {
  const AUTH_KEY = "caprio_admin_unlocked";

  const loginPanel = document.getElementById("login-panel");
  const adminApp = document.getElementById("admin-app");
  const loginForm = document.getElementById("login-form");
  const loginStatus = document.getElementById("login-status");
  const appStatus = document.getElementById("app-status");
  const collectionsEl = document.getElementById("collections-admin");

  const productModal = document.getElementById("product-modal");
  const productForm = document.getElementById("product-form");
  const collectionModal = document.getElementById("collection-modal");
  const collectionForm = document.getElementById("collection-form");
  const confirmModal = document.getElementById("confirm-modal");
  const cropModal = document.getElementById("crop-modal");
  const cropImage = document.getElementById("crop-image");
  const cropFile = document.getElementById("crop-file");
  const cropStage = document.getElementById("crop-stage");
  const cropPreviewFrame = document.getElementById("crop-preview-frame");
  const cropPreviewCanvas = document.getElementById("crop-preview-canvas");
  const cropZoomRange = document.getElementById("crop-zoom-range");
  const cropStatus = document.getElementById("crop-status");
  const cropModalTitle = document.getElementById("crop-modal-title");
  const cropModalHint = document.getElementById("crop-modal-hint");
  const logoModePanel = document.getElementById("logo-mode-panel");
  const cropLogoText = document.getElementById("crop-logo-text");

  const DEFAULT_BRAND = {
    hero: "assets/brand/hero-bg.svg",
    favicon: "assets/brand/placeholder.svg",
    logo: "assets/brand/placeholder.svg",
    product: "assets/brand/placeholder.svg",
  };

  const CROP_PRESETS = {
    thumb: {
      title: "Frame product thumbnail",
      hint: "Drag to reposition. Zoom to decide what stays in the square. The bright area and the preview are the final cut.",
      aspectRatio: 1,
      outW: 1000,
      outH: 1000,
      wide: false,
      frameClass: "",
      mime: "image/jpeg",
      quality: 0.9,
      ext: "jpg",
      defaultPath: DEFAULT_BRAND.product,
    },
    gallery: {
      title: "Frame gallery photo",
      hint: "Drag to reposition. Zoom to decide what stays in the square. The bright area and the preview are the final cut.",
      aspectRatio: 1,
      outW: 1000,
      outH: 1000,
      wide: false,
      frameClass: "",
      mime: "image/jpeg",
      quality: 0.9,
      ext: "jpg",
      defaultPath: DEFAULT_BRAND.product,
    },
    hero: {
      title: "Frame hero image",
      hint: "Drag to reposition. Zoom to decide what fills the hero. The bright area and the preview are the final cut.",
      aspectRatio: 16 / 9,
      outW: 1920,
      outH: 1080,
      wide: true,
      frameClass: "is-wide",
      mime: "image/jpeg",
      quality: 0.9,
      ext: "jpg",
      defaultPath: DEFAULT_BRAND.hero,
    },
    favicon: {
      title: "Frame favicon",
      hint: "Drag to reposition. Zoom to frame the square icon browsers show in the tab.",
      aspectRatio: 1,
      outW: 512,
      outH: 512,
      wide: false,
      frameClass: "",
      mime: "image/png",
      quality: undefined,
      ext: "png",
      defaultPath: DEFAULT_BRAND.favicon,
    },
    logo: {
      title: "Change logo",
      hint: "Crop as tightly as you want around the mark — drag any edge/corner. The navbar scales it to nearly full height with light padding.",
      aspectRatio: NaN,
      outMaxW: 2400,
      outMaxH: 1200,
      wide: false,
      freeCrop: true,
      frameClass: "is-free",
      mime: "image/png",
      quality: undefined,
      ext: "png",
      defaultPath: DEFAULT_BRAND.logo,
    },
  };

  let confirmAction = null;
  let confirmAltAction = null;

  let state = { collections: [] };
  let copyState = SiteCopy.normalize(null);
  let cropper = null;
  let cropMode = null; // 'thumb' | 'gallery' | 'hero' | 'favicon' | 'logo'
  let cropObjectUrl = null;
  let cropReplaceGalleryIndex = null;
  let pendingLogoSourceBlob = null;
  let cropShowingDefault = false;
  let zoomMin = 0.1;
  let zoomMax = 3;
  let zoomSyncing = false;
  let galleryDraft = [];
  /** path -> blob: URL so admin thumbs show immediately before Pages deploys */
  const localAssetUrls = new Map();
  let copySaveSeq = 0;
  let copySaveChain = Promise.resolve();
  let copySaveQueued = false;

  const landingPreview = document.getElementById("landing-preview");
  const copyStatusChip = document.getElementById("copy-status");
  const copyStatusBanner = document.getElementById("copy-status-banner");

  function setBanner(el, message, type) {
    if (!el) return;
    if (!message) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = message;
    el.className = `status-banner ${type || ""}`;
    el.classList.remove("hidden");
  }

  function friendlyError(err) {
    const msg = String(err?.message || err || "Something went wrong.");
    if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
      return "Couldn’t reach GitHub (browser blocked the request). Hard-refresh admin, confirm you’re signed in, and try again.";
    }
    if (/GitHub API\s*\(/i.test(msg)) {
      return msg.replace(/^GitHub API\s*/i, "GitHub ");
    }
    if (/GitHub API:\s*/i.test(msg)) {
      return msg.replace(/^GitHub API:\s*/i, "GitHub: ");
    }
    return msg;
  }

  const productModalStatus = () =>
    document.getElementById("product-modal-status");

  function requireToken() {
    if (!GitHub.getToken()) {
      throw new Error("Sign in again — password missing from this session.");
    }
  }

  async function persist(message) {
    requireToken();
    setBanner(appStatus, "Saving to GitHub…", "");
    await GitHub.saveJson(SITE.dataPath, state, message);
    setBanner(appStatus, "Saved. GitHub Pages may take a minute to update.", "ok");
  }

  function unlockUI() {
    sessionStorage.setItem(AUTH_KEY, "1");
    loginPanel.classList.add("hidden");
    adminApp.classList.remove("hidden");
    loadData();
  }

  function lockUI() {
    sessionStorage.removeItem(AUTH_KEY);
    GitHub.clearToken();
    adminApp.classList.add("hidden");
    loginPanel.classList.remove("hidden");
    loginForm.reset();
    setBanner(loginStatus, "", "");
  }

  async function loadData() {
    try {
      const [store, copy] = await Promise.all([
        Store.loadStore(),
        SiteCopy.loadCopy(),
      ]);
      state = store;
      copyState = copy;
      renderLandingPreview();
      renderCollections();
      setBanner(appStatus, "", "");
      setBanner(copyStatusBanner, "", "");
    } catch (err) {
      console.error(err);
      setBanner(appStatus, err.message, "error");
    }
  }

  function editable(key, tag, className, extraAttrs = "") {
    const value = escapeHtml(copyState[key] || "");
    return `<${tag} class="${className}" data-copy="${key}" contenteditable="true" spellcheck="true" ${extraAttrs}>${value}</${tag}>`;
  }

  function logoModeLabel(mode) {
    if (mode === "image") return "Image only";
    if (mode === "image-text") return "Image + text";
    return "Text only";
  }

  function selectedCropLogoMode() {
    const checked = cropModal.querySelector(
      'input[name="crop-logo-mode"]:checked'
    );
    return checked?.value || copyState.logoMode || "text";
  }

  function syncCropLogoMode(mode) {
    const next = mode || copyState.logoMode || "text";
    cropModal.querySelectorAll('input[name="crop-logo-mode"]').forEach((input) => {
      input.checked = input.value === next;
    });
    if (cropLogoText) {
      cropLogoText.value = copyState.navBrand || "";
    }
    refreshLogoTextField(next);
  }

  function refreshLogoTextField(mode) {
    if (!cropLogoText) return;
    const next = mode || selectedCropLogoMode();
    const textEnabled = next === "text" || next === "image-text";
    cropLogoText.disabled = !textEnabled;
    cropLogoText.classList.toggle("is-disabled", !textEnabled);
    cropLogoText.setAttribute("aria-disabled", textEnabled ? "false" : "true");
  }

  function refreshLogoApplyState() {
    if (cropMode !== "logo") return;
    const mode = selectedCropLogoMode();
    refreshLogoTextField(mode);
    const applyBtn = document.getElementById("btn-apply-crop");
    if (mode === "text") {
      applyBtn.disabled = false;
      return;
    }
    applyBtn.disabled = !(cropper || copyState.logoImage);
  }

  function renderLandingPreview() {
    landingPreview.innerHTML = `
      <div class="landing-preview__seo">
        <div>
          <div class="landing-preview__seo-label">Browser tab title</div>
          ${editable("documentTitle", "div", "")}
        </div>
        <div>
          <div class="landing-preview__seo-label">Meta description</div>
          ${editable("metaDescription", "div", "")}
        </div>
        <div class="landing-preview__favicon-row">
          <div class="landing-preview__seo-label">Favicon</div>
          <div class="landing-preview__favicon-tools">
            <img
              id="landing-favicon-preview"
              class="landing-preview__favicon-img"
              src="${copyState.favicon ? resolveAssetSrc(copyState.favicon) : assetUrl("assets/brand/placeholder.svg")}"
              alt="Favicon preview"
            />
            <button type="button" class="btn btn-secondary btn-sm" data-change-favicon>
              Change favicon
            </button>
          </div>
        </div>
        <div class="landing-preview__logo-row">
          <div class="landing-preview__seo-label">Navbar logo</div>
          <div class="landing-preview__favicon-tools">
            <img
              id="landing-logo-preview"
              class="landing-preview__logo-img"
              src="${copyState.logoImage ? resolveAssetSrc(copyState.logoImage) : assetUrl("assets/brand/placeholder.svg")}"
              alt="Logo preview"
            />
            <span class="landing-preview__logo-mode-chip">${escapeHtml(logoModeLabel(copyState.logoMode))}</span>
            <button type="button" class="btn btn-secondary btn-sm" data-change-logo>
              Change logo
            </button>
          </div>
        </div>
      </div>

      <header class="site-header">
        <div class="site-header__inner">
          <a class="brand" href="#" data-site-brand data-logo-mode="${escapeHtml(copyState.logoMode || "text")}">
            <img class="brand__logo" data-brand-logo alt="" hidden />
            ${editable("navBrand", "span", "brand__text", 'data-brand-text')}
          </a>
          ${editable("navBrowse", "a", "nav-link", 'href="#"')}
        </div>
      </header>

      <section class="hero${copyState.heroImage ? " has-custom-hero" : ""}" aria-label="Hero">
        <div class="hero__media" data-hero-media aria-hidden="true"></div>
        <div class="hero__glow" aria-hidden="true"></div>
        <div class="landing-preview__hero-tools">
          <button type="button" class="btn btn-secondary btn-sm" data-change-hero>
            Change hero image
          </button>
        </div>
        <div class="hero__content">
          ${editable("heroBrand", "h1", "hero__brand")}
          ${editable("heroLede", "p", "hero__lede")}
          ${editable("heroCta", "a", "hero__cta", 'href="#"')}
        </div>
      </section>

      <main class="collections wrap">
        ${editable("sectionKicker", "p", "section-kicker")}
        ${editable("sectionTitle", "h2", "section-title")}
        <div class="collection-search">
          ${editable("searchPlaceholder", "div", "collection-search__input landing-preview__search-ph")}
        </div>
        <div class="landing-preview__note">
          Collections and products are managed below — only editable page copy is shown here.
          <div class="landing-preview__tile-sample">
            <span class="landing-preview__seo-label">Product tile button</span>
            ${editable("tileAffiliateCta", "span", "product-card__link landing-preview__editable-cta")}
          </div>
        </div>
      </main>

      <footer class="site-footer">
        <div class="wrap site-footer__inner">
          ${editable("footerText", "p", "")}
          <span class="footer-lock" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <rect x="5" y="11" width="14" height="10" rx="2"></rect>
              <path d="M8 11V8a4 4 0 0 1 8 0v3"></path>
            </svg>
          </span>
        </div>
      </footer>

      <div class="landing-preview__detail">
        <h3>Product detail popup text</h3>
        <div class="form-grid">
          <div class="form-row">
            <label>Affiliate button</label>
            ${editable("detailAffiliateCta", "div", "btn btn-primary landing-preview__editable-btn")}
          </div>
          <div class="form-row">
            <label>Empty description fallback</label>
            ${editable("detailNoDescription", "div", "")}
          </div>
        </div>
      </div>
    `;

    const heroMedia = landingPreview.querySelector("[data-hero-media]");
    if (heroMedia) {
      const heroPath = copyState.heroImage || "";
      SiteCopy.applyHeroMedia(
        heroMedia,
        heroPath,
        heroPath ? localAssetUrls.get(heroPath) : ""
      );
    }

    SiteCopy.applyFavicon(
      copyState.favicon || "",
      copyState.favicon ? localAssetUrls.get(copyState.favicon) : ""
    );
    SiteCopy.applyBrand(
      copyState,
      copyState.logoImage ? localAssetUrls.get(copyState.logoImage) : ""
    );
  }

  function scheduleCopySave() {
    copyStatusChip.textContent = "Saving…";
    enqueueCopySave();
  }

  function enqueueCopySave() {
    copySaveQueued = true;
    copySaveChain = copySaveChain
      .catch(() => {})
      .then(async () => {
        if (!copySaveQueued) return;
        copySaveQueued = false;
        await saveCopy();
      })
      .catch((err) => {
        console.error(err);
        copyStatusChip.textContent = "Save failed";
        setBanner(copyStatusBanner, err.message, "error");
      });
  }

  async function saveCopy() {
    requireToken();
    const seq = ++copySaveSeq;
    const payload = { ...copyState };
    setBanner(copyStatusBanner, "Publishing landing copy…", "");
    await GitHub.saveJson(
      SITE.copyPath,
      payload,
      "Update landing page copy"
    );
    // If newer edits landed while we were saving, queue another pass
    if (seq !== copySaveSeq || copySaveQueued) {
      copySaveQueued = true;
      enqueueCopySave();
      return;
    }
    copyStatusChip.textContent = "Saved";
    setBanner(
      copyStatusBanner,
      "Published. GitHub Pages may take a minute to update.",
      "ok"
    );
  }

  landingPreview.addEventListener("click", (e) => {
    const heroBtn = e.target.closest("[data-change-hero]");
    if (heroBtn) {
      e.preventDefault();
      openCropper("hero");
      return;
    }
    const faviconBtn = e.target.closest("[data-change-favicon]");
    if (faviconBtn) {
      e.preventDefault();
      openCropper("favicon");
      return;
    }
    const logoBtn = e.target.closest("[data-change-logo]");
    if (logoBtn) {
      e.preventDefault();
      openCropper("logo");
      return;
    }
    const link = e.target.closest("a");
    if (link) e.preventDefault();
    const toggle = e.target.closest(".collection__toggle");
    if (toggle) {
      e.preventDefault();
      const section = toggle.closest(".collection");
      section?.classList.toggle("is-open");
      return;
    }
  });

  landingPreview.addEventListener("keydown", (e) => {
    const field = e.target.closest("[data-copy][contenteditable='true']");
    if (!field) return;
    const key = field.getAttribute("data-copy");
    const multiline = key === "heroLede" || key === "footerText" || key === "metaDescription";
    if (e.key === "Enter" && !multiline) {
      e.preventDefault();
      field.blur();
    }
  });

  landingPreview.addEventListener("input", (e) => {
    const field = e.target.closest("[data-copy][contenteditable='true']");
    if (!field) return;
    const key = field.getAttribute("data-copy");
    copyState[key] = field.textContent || "";
    copyStatusChip.textContent = "Unsaved";
    if (key === "navBrand") {
      SiteCopy.applyBrand(
        copyState,
        copyState.logoImage ? localAssetUrls.get(copyState.logoImage) : ""
      );
    }
  });

  landingPreview.addEventListener("focusout", (e) => {
    const field = e.target.closest("[data-copy][contenteditable='true']");
    if (!field) return;
    // Still inside another editable in the preview? don't save yet
    const next = e.relatedTarget;
    if (next && landingPreview.contains(next) && next.closest("[data-copy][contenteditable='true']")) {
      return;
    }
    const key = field.getAttribute("data-copy");
    copyState[key] = field.textContent || "";
    scheduleCopySave();
  });

  const DRAG_HANDLE_SVG = `
    <svg class="drag-handle__icon" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="7" cy="5" r="1.6"/><circle cx="13" cy="5" r="1.6"/>
      <circle cx="7" cy="10" r="1.6"/><circle cx="13" cy="10" r="1.6"/>
      <circle cx="7" cy="15" r="1.6"/><circle cx="13" cy="15" r="1.6"/>
    </svg>`;

  function renderCollections() {
    const cols = Store.sortByOrder(state.collections);
    if (!cols.length) {
      collectionsEl.innerHTML =
        '<div class="empty-state">No collections yet. Create one to get started.</div>';
      return;
    }

    collectionsEl.innerHTML = cols
      .map((col) => {
        const products = Store.sortByOrder(col.products || []);
        const productRows = products
          .map(
            (p) => `
            <div class="product-admin${p.archived ? " is-hidden-item" : ""}" data-product-id="${p.id}" data-col="${col.id}" data-sortable-item data-open-product>
              <button type="button" class="drag-handle" aria-label="Drag to reorder product" title="Drag to reorder" data-drag-handle>
                ${DRAG_HANDLE_SVG}
              </button>
              <div class="product-admin__thumb">
                <img src="${productThumbSrc(p.thumbnail)}" alt="" />
              </div>
              <div class="product-admin__meta">
                <strong>${escapeHtml(p.title)}</strong>
                <span>${p.archived ? "Hidden · " : ""}${escapeHtml(p.affiliateUrl || "No affiliate link")}</span>
              </div>
              <div class="product-admin__actions">
                <button class="btn btn-ghost btn-sm" type="button" data-copy-product-link="${escapeHtml(p.id)}" data-col="${escapeHtml(col.id)}">Copy Shareable Link</button>
                <button class="btn btn-ghost btn-sm" type="button" data-archive-product="${p.id}" data-col="${col.id}">${p.archived ? "Unhide" : "Hide"}</button>
              </div>
            </div>`
          )
          .join("");

        return `
          <section class="collection-admin${col.archived ? " is-hidden-item" : ""}" data-collection-id="${col.id}" data-sortable-item>
            <div class="collection-admin__head" data-open-collection="${col.id}">
              <div class="collection-admin__title-row">
                <button type="button" class="drag-handle" aria-label="Drag to reorder collection" title="Drag to reorder" data-drag-handle>
                  ${DRAG_HANDLE_SVG}
                </button>
                <h3>${escapeHtml(col.title)} ${col.archived ? '<span class="chip archived">Hidden</span>' : ""}</h3>
              </div>
              <div class="form-actions">
                <button class="btn btn-ghost btn-sm" type="button" data-copy-collection-link="${escapeHtml(col.id)}">Copy Shareable Link</button>
                <button class="btn btn-ghost btn-sm" type="button" data-archive-col="${col.id}">${col.archived ? "Unhide" : "Hide"}</button>
                <button class="btn btn-primary btn-sm" type="button" data-add-product="${col.id}">Add product</button>
              </div>
            </div>
            <div class="product-admin-list" data-product-list data-col="${col.id}">
              ${productRows || '<p class="empty-state" style="margin:0;border:0;border-radius:0">No products yet.</p>'}
            </div>
          </section>`;
      })
      .join("");

    bindAllSortables();
  }

  function findCollection(id) {
    return state.collections.find((c) => c.id === id);
  }

  function findProduct(colId, productId) {
    const col = findCollection(colId);
    return col?.products.find((p) => p.id === productId);
  }

  function reindex(items) {
    items.forEach((item, i) => {
      item.order = i;
    });
  }

  function reorderListByDomIds(list, ids) {
    const map = new Map(list.map((item) => [item.id, item]));
    const next = ids.map((id) => map.get(id)).filter(Boolean);
    // Keep any items missing from DOM (shouldn't happen) at the end
    list.forEach((item) => {
      if (!ids.includes(item.id)) next.push(item);
    });
    reindex(next);
    list.length = 0;
    list.push(...next);
  }

  function bindSortableList(container, itemSelector, { onDrop }) {
    const LONG_PRESS_MS = 420;
    const MOVE_CANCEL_PX = 12;
    let active = null;

    function clearLiftHints() {
      container
        .querySelectorAll(".is-drag-ready, .is-dragging, .is-drop-target")
        .forEach((el) => {
          el.classList.remove("is-drag-ready", "is-dragging", "is-drop-target");
        });
    }

    function listItems() {
      return [...container.children].filter((el) =>
        el.matches?.(itemSelector)
      );
    }

    function startDrag(item, pointerId, clientX, clientY) {
      clearTimeout(active?.timer);
      active = {
        item,
        pointerId,
        startX: clientX,
        startY: clientY,
        dragging: true,
        timer: null,
        moved: false,
      };
      item.classList.remove("is-drag-ready");
      item.classList.add("is-dragging");
      item.setPointerCapture?.(pointerId);
      if (navigator.vibrate) navigator.vibrate(18);
    }

    function armLongPress(item, pointerId, clientX, clientY, fromHandle) {
      active = {
        item,
        pointerId,
        startX: clientX,
        startY: clientY,
        dragging: false,
        timer: null,
        moved: false,
        fromHandle,
      };

      // Grip handle starts immediately; row body uses long-press (mobile)
      if (fromHandle) {
        startDrag(item, pointerId, clientX, clientY);
        return;
      }

      item.classList.add("is-drag-ready");
      active.timer = setTimeout(() => {
        if (!active || active.item !== item || active.moved) return;
        startDrag(item, pointerId, clientX, clientY);
      }, LONG_PRESS_MS);
    }

    function onPointerDown(e) {
      if (e.button != null && e.button !== 0) return;
      if (e.target.closest("button:not([data-drag-handle]), a, input, textarea, select")) {
        return;
      }

      const item = e.target.closest(itemSelector);
      if (!item || !container.contains(item)) return;
      if (item.parentElement !== container) return;

      // Don't let collection sorting capture product-row gestures
      if (
        itemSelector === ".collection-admin" &&
        e.target.closest("[data-product-list]")
      ) {
        return;
      }
      if (
        itemSelector === ".collection-admin" &&
        !e.target.closest(".collection-admin__head")
      ) {
        return;
      }

      const fromHandle = Boolean(e.target.closest("[data-drag-handle]"));
      const isCoarse = window.matchMedia("(pointer: coarse)").matches;
      // Desktop: grip only. Mobile: grip or long-press on the row.
      if (!fromHandle && !isCoarse) return;

      e.preventDefault();
      armLongPress(item, e.pointerId, e.clientX, e.clientY, fromHandle);
    }

    function onPointerMove(e) {
      if (!active || active.pointerId !== e.pointerId) return;
      const dx = e.clientX - active.startX;
      const dy = e.clientY - active.startY;

      if (!active.dragging) {
        if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
          active.moved = true;
          clearTimeout(active.timer);
          active.item.classList.remove("is-drag-ready");
          active = null;
        }
        return;
      }

      e.preventDefault();
      const y = e.clientY;
      const siblings = listItems().filter((el) => el !== active.item);
      siblings.forEach((el) => el.classList.remove("is-drop-target"));
      let placed = false;
      for (const sibling of siblings) {
        const rect = sibling.getBoundingClientRect();
        const mid = rect.top + rect.height / 2;
        if (y < mid) {
          sibling.classList.add("is-drop-target");
          container.insertBefore(active.item, sibling);
          placed = true;
          break;
        }
      }
      if (!placed) {
        container.appendChild(active.item);
      }
    }

    async function finish(e) {
      if (!active || (e && active.pointerId !== e.pointerId)) return;
      const wasDragging = active.dragging;
      const item = active.item;
      clearTimeout(active.timer);
      active = null;
      clearLiftHints();
      item.classList.remove("is-dragging", "is-drag-ready");

      if (!wasDragging) return;

      const ids = listItems().map(
        (el) => el.dataset.collectionId || el.dataset.productId
      );
      try {
        await onDrop(ids);
      } catch (err) {
        console.error(err);
        setBanner(appStatus, err.message, "error");
        renderCollections();
      }
    }

    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("pointermove", onPointerMove);
    container.addEventListener("pointerup", finish);
    container.addEventListener("pointercancel", finish);
  }

  function bindAllSortables() {
    // Rebind by cloning node to drop old listeners — replace with fresh container wiring via flag
    if (!collectionsEl.dataset.dndBound) {
      collectionsEl.dataset.dndBound = "1";
      bindSortableList(collectionsEl, ".collection-admin", {
        onDrop: async (ids) => {
          await withSave(() => {
            reorderListByDomIds(state.collections, ids);
          }, "Reorder collections");
        },
      });
    }

    collectionsEl.querySelectorAll("[data-product-list]").forEach((list) => {
      if (list.dataset.dndBound) return;
      list.dataset.dndBound = "1";
      const colId = list.dataset.col;
      bindSortableList(list, ".product-admin", {
        onDrop: async (ids) => {
          const col = findCollection(colId);
          if (!col) return;
          await withSave(() => {
            reorderListByDomIds(col.products, ids);
          }, "Reorder products");
        },
      });
    });
  }

  async function withSave(action, message, { errorBanner } = {}) {
    const snapshot = JSON.parse(JSON.stringify(state));
    try {
      await action();
      await persist(message);
      renderCollections();
      renderLandingPreview();
      return true;
    } catch (err) {
      console.error(err);
      state = Store.normalize(snapshot);
      const nice = friendlyError(err);
      setBanner(errorBanner || appStatus, nice, "error");
      if (errorBanner && errorBanner !== appStatus) {
        setBanner(appStatus, "", "");
      }
      renderCollections();
      renderLandingPreview();
      return false;
    }
  }

  function rememberLocalAsset(path, blob) {
    if (!path || !blob) return "";
    const prev = localAssetUrls.get(path);
    if (prev) URL.revokeObjectURL(prev);
    const url = URL.createObjectURL(blob);
    localAssetUrls.set(path, url);
    return url;
  }

  function resolveAssetSrc(path) {
    if (!path) return assetUrl("assets/brand/placeholder.svg");
    return localAssetUrls.get(path) || assetUrl(path);
  }

  function productThumbSrc(path) {
    return resolveAssetSrc(path);
  }

  function normalizeAffiliateUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
  }

  function openModal(el) {
    el.classList.add("is-open");
    el.setAttribute("aria-hidden", "false");
  }

  function closeModal(el) {
    el.classList.remove("is-open");
    el.setAttribute("aria-hidden", "true");
  }

  const PUBLIC_SITE_URL = "https://capriocollections.com/";

  function deepLinkUrl(kind, id) {
    const url = new URL(PUBLIC_SITE_URL);
    url.searchParams.set(kind, id);
    return url.toString();
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {
        // Fall through to the textarea copy below.
      }
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (err) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  function flashCopied(button, ok) {
    if (!button) return;
    const original = button.dataset.copyLabel || button.textContent;
    button.dataset.copyLabel = original;
    button.textContent = ok ? "Copied" : "Copy failed";
    clearTimeout(button._copyTimer);
    button._copyTimer = setTimeout(() => {
      button.textContent = original;
    }, 1600);
  }

  async function copyDeepLink(kind, id, button) {
    const ok = await copyText(deepLinkUrl(kind, id));
    flashCopied(button, ok);
  }

  function showDeepLinkField(fieldId, inputId, kind, id) {
    const field = document.getElementById(fieldId);
    const input = document.getElementById(inputId);
    if (!field || !input) return;
    if (!id) {
      field.hidden = true;
      input.value = "";
      return;
    }
    input.value = deepLinkUrl(kind, id);
    field.hidden = false;
  }

  function openCollectionModal(collection) {
    document.getElementById("collection-edit-id").value = collection?.id || "";
    document.getElementById("collection-title").value = collection?.title || "";
    document.getElementById("collection-modal-title").textContent = collection
      ? "Edit collection"
      : "New collection";
    document.getElementById("collection-submit").textContent = collection
      ? "Save changes"
      : "Create collection";

    const hideBtn = document.getElementById("collection-hide-btn");
    const danger = document.getElementById("collection-danger");
    if (collection) {
      hideBtn.hidden = false;
      hideBtn.textContent = collection.archived ? "Unhide collection" : "Hide collection";
      danger.hidden = false;
    } else {
      hideBtn.hidden = true;
      danger.hidden = true;
    }

    showDeepLinkField(
      "collection-deep-link-field",
      "collection-deep-link",
      "collection",
      collection?.id || ""
    );
    setBanner(document.getElementById("collection-modal-status"), "", "");
    openModal(collectionModal);
    setTimeout(() => document.getElementById("collection-title").focus(), 50);
  }

  function closeCollectionModal() {
    closeModal(collectionModal);
    collectionForm.reset();
    document.getElementById("collection-edit-id").value = "";
    document.getElementById("collection-hide-btn").hidden = true;
    document.getElementById("collection-danger").hidden = true;
    setBanner(document.getElementById("collection-modal-status"), "", "");
  }

  function openConfirmModal({
    title,
    body,
    confirmLabel = "Delete",
    altLabel = "",
    onConfirm,
    onAlt = null,
  }) {
    document.getElementById("confirm-modal-title").textContent = title;
    document.getElementById("confirm-modal-body").textContent = body;
    document.getElementById("confirm-accept").textContent = confirmLabel;
    const altBtn = document.getElementById("confirm-alt");
    if (altLabel && onAlt) {
      altBtn.hidden = false;
      altBtn.textContent = altLabel;
      confirmAltAction = onAlt;
    } else {
      altBtn.hidden = true;
      confirmAltAction = null;
    }
    confirmAction = onConfirm;
    openModal(confirmModal);
  }

  function closeConfirmModal() {
    closeModal(confirmModal);
    confirmAction = null;
    confirmAltAction = null;
    document.getElementById("confirm-alt").hidden = true;
  }

  function requestDeleteCollection(col) {
    const count = (col.products || []).length;
    const productLine =
      count === 0
        ? "This collection has no products."
        : count === 1
          ? "All connected products will also be deleted (1 product)."
          : `All connected products will also be deleted (${count} products).`;

    openConfirmModal({
      title: "Delete collection?",
      body: `Deleting “${col.title}” can’t be undone.\n\n${productLine}\n\nMove products to another collection before deleting if you want to keep them, or hide this collection instead so it’s not visible to the public.`,
      confirmLabel: "Delete collection",
      altLabel: col.archived ? "" : "Hide instead",
      onConfirm: async () => {
        closeCollectionModal();
        await withSave(() => {
          state.collections = state.collections.filter((c) => c.id !== col.id);
          reindex(state.collections);
        }, `Delete collection ${col.title}`);
      },
      onAlt: col.archived
        ? null
        : async () => {
            closeCollectionModal();
            await withSave(() => {
              const latest = findCollection(col.id);
              if (latest) latest.archived = true;
            }, `Hide collection ${col.title}`);
          },
    });
  }

  function requestDeleteProduct(colId, product) {
    openConfirmModal({
      title: "Delete product?",
      body: `Delete “${product.title}”? This can’t be undone.`,
      confirmLabel: "Delete product",
      onConfirm: async () => {
        closeProductModal();
        await withSave(() => {
          const latest = findCollection(colId);
          if (!latest) return;
          latest.products = latest.products.filter((p) => p.id !== product.id);
          reindex(latest.products);
        }, `Delete product ${product.title}`);
      },
    });
  }

  function openProductModal(colId, product) {
    document.getElementById("product-collection-id").value = colId;
    document.getElementById("product-id").value = product?.id || "";
    document.getElementById("product-title").value = product?.title || "";
    document.getElementById("product-description").value =
      product?.description || "";
    document.getElementById("product-affiliate").value =
      product?.affiliateUrl || "";
    document.getElementById("product-thumbnail").value =
      product?.thumbnail || "";
    document.getElementById("product-thumb-preview").src = productThumbSrc(
      product?.thumbnail || ""
    );
    galleryDraft = [...(product?.images || [])];
    renderGalleryDraft();
    document.getElementById("product-modal-title").textContent = product
      ? "Edit product"
      : "New product";

    const hideBtn = document.getElementById("product-hide-btn");
    const danger = document.getElementById("product-danger");
    if (product) {
      hideBtn.hidden = false;
      hideBtn.textContent = product.archived ? "Unhide product" : "Hide product";
      danger.hidden = false;
    } else {
      hideBtn.hidden = true;
      danger.hidden = true;
    }

    showDeepLinkField(
      "product-deep-link-field",
      "product-deep-link",
      "product",
      product?.id || ""
    );
    setBanner(productModalStatus(), "", "");
    openModal(productModal);
    setTimeout(() => document.getElementById("product-title").focus(), 50);
  }

  function closeProductModal() {
    setBanner(productModalStatus(), "", "");
    document.getElementById("product-hide-btn").hidden = true;
    document.getElementById("product-danger").hidden = true;
    closeModal(productModal);
  }

  function renderGalleryDraft() {
    const el = document.getElementById("gallery-list");
    el.innerHTML = galleryDraft
      .map(
        (src, i) => `
        <div style="position:relative;width:72px;height:72px">
          <button type="button" data-edit-gallery="${i}" title="Adjust crop" style="display:block;width:100%;height:100%;padding:0;border:0;background:transparent;cursor:pointer;border-radius:8px;overflow:hidden">
            <img src="${resolveAssetSrc(src)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px;pointer-events:none" />
          </button>
          <button type="button" data-remove-gallery="${i}" class="btn btn-danger btn-sm" style="position:absolute;top:-6px;right:-6px;padding:0.15rem 0.4rem">×</button>
        </div>`
      )
      .join("");
  }

  function existingCropPath(mode) {
    if (mode === "hero") return copyState.heroImage || "";
    if (mode === "favicon") return copyState.favicon || "";
    // Prefer original upload so re-crop can expand beyond the last tight cut
    if (mode === "logo") return copyState.logoSource || copyState.logoImage || "";
    if (mode === "thumb") {
      return document.getElementById("product-thumbnail").value.trim();
    }
    return "";
  }

  function cropPreset() {
    return CROP_PRESETS[cropMode] || CROP_PRESETS.thumb;
  }

  function hasCustomCropImage(mode = cropMode) {
    if (!mode) return false;
    if (mode === "gallery") {
      return (
        cropReplaceGalleryIndex != null &&
        Boolean(galleryDraft[cropReplaceGalleryIndex])
      );
    }
    return Boolean(existingCropPath(mode));
  }

  function refreshRestoreDefaultState() {
    const btn = document.getElementById("btn-restore-default");
    if (!btn) return;
    btn.hidden = false;
    // Keep visible; only disable when already on the stock default with nothing custom saved
    const alreadyDefault =
      Boolean(cropShowingDefault) && !hasCustomCropImage(cropMode);
    btn.disabled = alreadyDefault;
    btn.title = alreadyDefault
      ? "Already using the default image"
      : "Remove the uploaded image and restore the site default";
  }

  function clearCropPreview() {
    if (!cropPreviewCanvas) return;
    const ctx = cropPreviewCanvas.getContext("2d");
    ctx.clearRect(0, 0, cropPreviewCanvas.width, cropPreviewCanvas.height);
    ctx.fillStyle = "#1a2621";
    ctx.fillRect(0, 0, cropPreviewCanvas.width, cropPreviewCanvas.height);
  }

  function setCropZoomEnabled(on) {
    cropZoomRange.disabled = !on;
    document.getElementById("btn-zoom-in").disabled = !on;
    document.getElementById("btn-zoom-out").disabled = !on;
    if (!on) cropZoomRange.value = "0";
  }

  function openCropper(mode, opts = {}) {
    cropMode = mode;
    pendingLogoSourceBlob = null;
    cropShowingDefault = false;
    cropReplaceGalleryIndex = Number.isInteger(opts.galleryIndex)
      ? opts.galleryIndex
      : null;
    const preset = cropPreset();
    destroyCropper();
    cropImage.removeAttribute("src");
    cropStage.classList.remove("has-image");
    cropPreviewFrame.classList.remove("is-wide", "is-logo", "is-free");
    if (preset.frameClass) cropPreviewFrame.classList.add(preset.frameClass);
    cropModalTitle.textContent = preset.title;
    cropModalHint.textContent = preset.hint;
    const previewW = preset.wide ? 400 : 320;
    const previewH = preset.freeCrop
      ? 180
      : Math.round(previewW / preset.aspectRatio);
    cropPreviewCanvas.width = previewW;
    cropPreviewCanvas.height = previewH;
    cropPreviewFrame.style.aspectRatio = preset.freeCrop
      ? "16 / 9"
      : "";
    clearCropPreview();
    setCropZoomEnabled(false);
    document.getElementById("btn-apply-crop").disabled = true;
    setBanner(cropStatus, "", "");
    const isLogo = mode === "logo";
    logoModePanel.classList.toggle("hidden", !isLogo);
    if (isLogo) {
      syncCropLogoMode(copyState.logoMode || "text");
      refreshLogoApplyState();
    }
    cropModal.classList.add("is-open");
    cropModal.setAttribute("aria-hidden", "false");
    cropFile.value = "";
    refreshRestoreDefaultState();

    const existing =
      opts.path ||
      (cropReplaceGalleryIndex != null
        ? galleryDraft[cropReplaceGalleryIndex] || ""
        : existingCropPath(mode));

    if (existing) {
      cropShowingDefault = false;
      loadCropFromPath(existing);
    } else if (preset.defaultPath) {
      cropShowingDefault = true;
      loadCropFromPath(preset.defaultPath).then(() => {
        setBanner(
          cropStatus,
          "Default image loaded. Choose a photo to replace it, or keep browsing with Restore Default Image after uploads.",
          ""
        );
        refreshRestoreDefaultState();
      });
    } else if (!isLogo) {
      cropFile.click();
    }
  }

  function destroyCropper() {
    if (cropper) {
      cropper.destroy();
      cropper = null;
    }
    cropImage.onload = null;
    cropImage.onerror = null;
    cropImage.removeAttribute("src");
    if (cropObjectUrl) {
      URL.revokeObjectURL(cropObjectUrl);
      cropObjectUrl = null;
    }
  }

  function closeCropper() {
    destroyCropper();
    cropStage.classList.remove("has-image");
    setCropZoomEnabled(false);
    clearCropPreview();
    setBanner(cropStatus, "", "");
    logoModePanel.classList.add("hidden");
    const applyBtn = document.getElementById("btn-apply-crop");
    applyBtn.disabled = true;
    applyBtn.textContent = "Apply & save";
    cropModal.classList.remove("is-open");
    cropModal.setAttribute("aria-hidden", "true");
    cropMode = null;
    cropReplaceGalleryIndex = null;
    pendingLogoSourceBlob = null;
    cropShowingDefault = false;
  }

  function syncZoomSlider() {
    if (!cropper || zoomSyncing) return;
    const imageData = cropper.getImageData();
    if (!imageData.naturalWidth) return;
    const current = imageData.width / imageData.naturalWidth;
    const span = Math.max(zoomMax - zoomMin, 0.0001);
    const pct = ((current - zoomMin) / span) * 100;
    zoomSyncing = true;
    cropZoomRange.value = String(Math.max(0, Math.min(100, pct)));
    zoomSyncing = false;
  }

  function updateLivePreview() {
    if (!cropper || !cropMode) return;
    const preset = cropPreset();
    const data = cropper.getData(true);
    const cropW = Math.max(1, data.width || 1);
    const cropH = Math.max(1, data.height || 1);
    const maxW = preset.wide ? 400 : 320;
    let w = maxW;
    let h = preset.freeCrop
      ? Math.round((maxW * cropH) / cropW)
      : cropPreviewCanvas.height || Math.round(maxW / preset.aspectRatio);
    if (preset.freeCrop) {
      const maxH = 220;
      if (h > maxH) {
        h = maxH;
        w = Math.round((maxH * cropW) / cropH);
      }
      cropPreviewCanvas.width = w;
      cropPreviewCanvas.height = h;
      cropPreviewFrame.style.aspectRatio = `${cropW} / ${cropH}`;
    } else {
      w = cropPreviewCanvas.width;
      h = cropPreviewCanvas.height || Math.round(w / preset.aspectRatio);
    }
    let canvas;
    try {
      canvas = cropper.getCroppedCanvas({
        width: w,
        height: h,
        imageSmoothingQuality: "medium",
      });
    } catch (_) {
      return;
    }
    if (!canvas) return;
    const ctx = cropPreviewCanvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(canvas, 0, 0, w, h);
  }

  function initCropperOnImage() {
    const preset = cropPreset();
    const freeCrop = Boolean(preset.freeCrop);
    cropper = new Cropper(cropImage, {
      aspectRatio: Number.isFinite(preset.aspectRatio) ? preset.aspectRatio : NaN,
      viewMode: freeCrop ? 0 : 1,
      dragMode: "move",
      autoCropArea: freeCrop ? 0.6 : 1,
      restore: false,
      guides: true,
      center: freeCrop,
      highlight: true,
      background: false,
      modal: true,
      cropBoxMovable: freeCrop,
      cropBoxResizable: freeCrop,
      toggleDragModeOnDblclick: false,
      minCropBoxWidth: freeCrop ? 4 : 0,
      minCropBoxHeight: freeCrop ? 4 : 0,
      responsive: true,
      ready() {
        const imageData = cropper.getImageData();
        zoomMin = imageData.width / imageData.naturalWidth;
        zoomMax = Math.max(zoomMin * 4, zoomMin + 0.35);
        setCropZoomEnabled(true);
        syncZoomSlider();
        updateLivePreview();
        if (cropMode === "logo") refreshLogoApplyState();
        else document.getElementById("btn-apply-crop").disabled = false;
      },
      crop() {
        updateLivePreview();
      },
      zoom() {
        syncZoomSlider();
        updateLivePreview();
      },
    });
  }

  function loadCropFile(file, { fromDefault = false } = {}) {
    if (!file || !cropMode) return;
    if (!file.type.startsWith("image/")) {
      setBanner(cropStatus, "Please choose an image file.", "error");
      return;
    }

    cropShowingDefault = Boolean(fromDefault);
    if (cropMode === "logo") {
      pendingLogoSourceBlob = fromDefault ? null : file;
    }

    destroyCropper();
    cropObjectUrl = URL.createObjectURL(file);
    cropStage.classList.add("has-image");
    if (!fromDefault) setBanner(cropStatus, "", "");

    cropImage.onload = () => {
      initCropperOnImage();
      refreshRestoreDefaultState();
    };
    cropImage.onerror = () => {
      setBanner(cropStatus, "Could not load that image.", "error");
      cropStage.classList.remove("has-image");
      setCropZoomEnabled(false);
    };
    cropImage.src = cropObjectUrl;
  }

  async function loadCropFromPath(path) {
    if (!path || !cropMode) return;
    const preset = cropPreset();
    const isDefault = path === preset.defaultPath;
    setBanner(
      cropStatus,
      isDefault ? "Loading default image…" : "Loading current image…",
      ""
    );
    try {
      let blob;
      const local = localAssetUrls.get(path);
      if (local) {
        const res = await fetch(local);
        if (!res.ok) throw new Error("Could not load current image.");
        blob = await res.blob();
      } else {
        const res = await fetch(`${assetUrl(path)}?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(
            "Could not load current image yet. Try Choose photo, or wait for Pages to finish deploying."
          );
        }
        blob = await res.blob();
      }
      const name = path.split("/").pop() || "image.jpg";
      const type =
        blob.type ||
        (/\.svg$/i.test(name)
          ? "image/svg+xml"
          : /\.png$/i.test(name)
            ? "image/png"
            : "image/jpeg");
      loadCropFile(new File([blob], name, { type }), { fromDefault: isDefault });
      if (!isDefault) {
        setBanner(
          cropStatus,
          "Current image loaded — reposition or zoom, then Apply & save. Use Choose photo to replace the source.",
          "ok"
        );
      }
      refreshRestoreDefaultState();
    } catch (err) {
      console.error(err);
      setBanner(cropStatus, friendlyError(err), "error");
      if (cropMode === "logo") refreshLogoApplyState();
      refreshRestoreDefaultState();
    }
  }

  async function restoreDefaultImage() {
    if (!cropMode) return;
    requireToken();
    const preset = cropPreset();
    const restoreBtn = document.getElementById("btn-restore-default");
    const applyBtn = document.getElementById("btn-apply-crop");
    restoreBtn.disabled = true;
    applyBtn.disabled = true;
    setBanner(cropStatus, "Restoring default image…", "");

    try {
      if (cropMode === "hero") {
        copyState.heroImage = "";
        await saveCopy();
        renderLandingPreview();
        setBanner(appStatus, "Hero restored to default.", "ok");
      } else if (cropMode === "favicon") {
        copyState.favicon = "";
        await saveCopy();
        renderLandingPreview();
        setBanner(appStatus, "Favicon restored to default.", "ok");
      } else if (cropMode === "logo") {
        copyState.logoImage = "";
        copyState.logoSource = "";
        copyState.logoMode = "text";
        pendingLogoSourceBlob = null;
        await saveCopy();
        renderLandingPreview();
        setBanner(appStatus, "Logo restored to default text brand.", "ok");
      } else if (cropMode === "thumb") {
        document.getElementById("product-thumbnail").value = "";
        document.getElementById("product-thumb-preview").src = productThumbSrc("");
        setBanner(productModalStatus(), "Thumbnail restored to default.", "ok");
        setBanner(appStatus, "Thumbnail restored to default.", "ok");
      } else if (cropMode === "gallery") {
        if (cropReplaceGalleryIndex != null) {
          galleryDraft.splice(cropReplaceGalleryIndex, 1);
          cropReplaceGalleryIndex = null;
          renderGalleryDraft();
          setBanner(productModalStatus(), "Gallery image removed.", "ok");
          setBanner(appStatus, "Gallery image restored (removed custom photo).", "ok");
          closeCropper();
          return;
        }
      }

      if (preset.defaultPath) {
        cropShowingDefault = true;
        await loadCropFromPath(preset.defaultPath);
        if (cropMode === "logo") {
          syncCropLogoMode("text");
          refreshLogoApplyState();
        }
        setBanner(cropStatus, "Default image restored.", "ok");
      } else {
        closeCropper();
      }
      refreshRestoreDefaultState();
    } catch (err) {
      console.error(err);
      setBanner(cropStatus, friendlyError(err), "error");
      refreshRestoreDefaultState();
      applyBtn.disabled = false;
      applyBtn.textContent = "Apply & save";
    }
  }

  function zoomByStep(dir) {
    if (!cropper) return;
    cropper.zoom(dir * 0.08);
  }

  function zoomFromSlider() {
    if (!cropper || zoomSyncing) return;
    const pct = Number(cropZoomRange.value) / 100;
    const target = zoomMin + pct * (zoomMax - zoomMin);
    zoomSyncing = true;
    cropper.zoomTo(target);
    zoomSyncing = false;
    updateLivePreview();
  }

  async function applyCrop() {
    if (!cropMode) return;
    requireToken();
    const preset = cropPreset();
    const applyBtn = document.getElementById("btn-apply-crop");
    applyBtn.disabled = true;
    applyBtn.textContent = "Saving…";

    try {
      if (cropMode === "logo") {
        const mode = selectedCropLogoMode();
        copyState.logoMode = mode;
        if (mode === "text" || mode === "image-text") {
          const brandText = (cropLogoText?.value || "").trim();
          if (!brandText) {
            throw new Error("Enter navbar text for this logo style.");
          }
          copyState.navBrand = brandText;
        }

        if (mode === "text") {
          setBanner(cropStatus, "Saving logo style…", "");
          await saveCopy();
          renderLandingPreview();
          setBanner(appStatus, "Logo set to text only.", "ok");
          setBanner(cropStatus, "Logo style saved.", "ok");
          closeCropper();
          return;
        }

        if (cropper) {
          setBanner(cropStatus, "Uploading cropped image…", "");
          if (pendingLogoSourceBlob) {
            const srcExt = /\.png$/i.test(pendingLogoSourceBlob.name || "")
              ? "png"
              : pendingLogoSourceBlob.type === "image/png"
                ? "png"
                : "jpg";
            const srcName = `logo-source-${Date.now()}.${srcExt}`;
            const srcPath = `assets/brand/${srcName}`;
            await GitHub.uploadBlob(
              srcPath,
              pendingLogoSourceBlob,
              `Upload ${srcName}`
            );
            rememberLocalAsset(srcPath, pendingLogoSourceBlob);
            copyState.logoSource = srcPath;
            pendingLogoSourceBlob = null;
          }
          const canvas = cropper.getCroppedCanvas({
            maxWidth: preset.outMaxW || 2400,
            maxHeight: preset.outMaxH || 1200,
            imageSmoothingQuality: "high",
          });
          if (!canvas) throw new Error("Could not create cropped image");
          const blob = await new Promise((resolve) =>
            canvas.toBlob(resolve, preset.mime || "image/png", preset.quality)
          );
          if (!blob) throw new Error("Could not create cropped image");
          const filename = `logo-${Date.now()}.${preset.ext || "png"}`;
          const path = `assets/brand/${filename}`;
          await GitHub.uploadBlob(path, blob, `Upload ${filename}`);
          rememberLocalAsset(path, blob);
          copyState.logoImage = path;
        } else if (!copyState.logoImage) {
          throw new Error("Upload a logo image before using this style.");
        }

        setBanner(cropStatus, "Saving logo…", "");
        await saveCopy();
        renderLandingPreview();
        setBanner(appStatus, "Logo updated.", "ok");
        setBanner(cropStatus, "Logo saved.", "ok");
        closeCropper();
        return;
      }

      if (!cropper) return;
      setBanner(cropStatus, "Uploading cropped image…", "");

      const canvas = cropper.getCroppedCanvas({
        width: preset.outW,
        height: preset.outH,
        imageSmoothingQuality: "high",
      });
      if (!canvas) throw new Error("Could not create cropped image");

      const mime = preset.mime || "image/jpeg";
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, mime, preset.quality)
      );
      if (!blob) throw new Error("Could not create cropped image");

      if (cropMode === "hero" || cropMode === "favicon") {
        const ext = preset.ext || "jpg";
        const filename = `${cropMode}-${Date.now()}.${ext}`;
        const path = `assets/brand/${filename}`;
        await GitHub.uploadBlob(path, blob, `Upload ${filename}`);
        rememberLocalAsset(path, blob);
        if (cropMode === "hero") {
          copyState.heroImage = path;
          setBanner(appStatus, "Hero image updated.", "ok");
          setBanner(cropStatus, "Hero image saved.", "ok");
        } else {
          copyState.favicon = path;
          setBanner(appStatus, "Favicon updated.", "ok");
          setBanner(cropStatus, "Favicon saved.", "ok");
        }
        await saveCopy();
        renderLandingPreview();
        closeCropper();
        return;
      }

      const productId =
        document.getElementById("product-id").value || uid("prd");
      if (!document.getElementById("product-id").value) {
        document.getElementById("product-id").value = productId;
      }

      const filename =
        cropMode === "thumb"
          ? `thumb-${Date.now()}.${preset.ext || "jpg"}`
          : `gallery-${Date.now()}.${preset.ext || "jpg"}`;
      const path = `assets/products/${productId}/${filename}`;

      setBanner(appStatus, "Uploading image…", "");
      await GitHub.uploadBlob(path, blob, `Upload ${filename}`);
      const localUrl = rememberLocalAsset(path, blob);

      if (cropMode === "thumb") {
        document.getElementById("product-thumbnail").value = path;
        document.getElementById("product-thumb-preview").src = localUrl;
      } else if (cropReplaceGalleryIndex != null) {
        galleryDraft[cropReplaceGalleryIndex] = path;
        cropReplaceGalleryIndex = null;
        renderGalleryDraft();
      } else {
        galleryDraft.push(path);
        renderGalleryDraft();
      }

      setBanner(productModalStatus(), "Image uploaded.", "ok");
      setBanner(appStatus, "Image uploaded.", "ok");
      closeCropper();
    } catch (err) {
      applyBtn.disabled = false;
      applyBtn.textContent = "Apply & save";
      throw err;
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ——— Events ———

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value.trim();
    if (!username || !password) {
      setBanner(loginStatus, "Enter a username and password.", "error");
      return;
    }

    const hash = await hashPassphrase(username);
    if (hash !== SITE.adminPassHash) {
      setBanner(loginStatus, "Incorrect username or password.", "error");
      return;
    }

    GitHub.setToken(password);
    try {
      setBanner(loginStatus, "Signing in…", "");
      await GitHub.verifyToken();
      setBanner(loginStatus, "", "");
      unlockUI();
    } catch (err) {
      GitHub.clearToken();
      setBanner(loginStatus, "Incorrect username or password.", "error");
      console.error(err);
    }
  });

  document.getElementById("btn-logout").addEventListener("click", lockUI);
  document.getElementById("btn-reload").addEventListener("click", loadData);

  document
    .getElementById("btn-add-collection")
    .addEventListener("click", () => openCollectionModal(null));

  collectionForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById("collection-modal-status");
    const title = document.getElementById("collection-title").value.trim();
    if (!title) {
      setBanner(statusEl, "Collection title is required.", "error");
      return;
    }
    const editId = document.getElementById("collection-edit-id").value;
    const submitBtn = document.getElementById("collection-submit");
    submitBtn.disabled = true;

    let ok = false;
    if (editId) {
      const col = findCollection(editId);
      if (!col) {
        setBanner(statusEl, "Could not find that collection.", "error");
        submitBtn.disabled = false;
        return;
      }
      ok = await withSave(
        () => {
          col.title = title;
        },
        `Rename collection to ${title}`,
        { errorBanner: statusEl }
      );
    } else {
      ok = await withSave(
        () => {
          state.collections.push({
            id: uid("col"),
            title,
            archived: false,
            order: state.collections.length,
            products: [],
          });
          reindex(Store.sortByOrder(state.collections));
        },
        `Add collection: ${title}`,
        { errorBanner: statusEl }
      );
    }

    submitBtn.disabled = false;
    if (ok) closeCollectionModal();
  });

  document.getElementById("collection-hide-btn").addEventListener("click", async () => {
    const editId = document.getElementById("collection-edit-id").value;
    const col = findCollection(editId);
    if (!col) return;
    const ok = await withSave(
      () => {
        col.archived = !col.archived;
      },
      `${col.archived ? "Hide" : "Unhide"} collection ${col.title}`,
      { errorBanner: document.getElementById("collection-modal-status") }
    );
    if (ok) closeCollectionModal();
  });

  document.getElementById("collection-delete-btn").addEventListener("click", () => {
    const editId = document.getElementById("collection-edit-id").value;
    const col = findCollection(editId);
    if (col) requestDeleteCollection(col);
  });

  document.querySelectorAll("[data-close-collection]").forEach((el) => {
    el.addEventListener("click", closeCollectionModal);
  });

  document.getElementById("confirm-accept").addEventListener("click", async () => {
    const action = confirmAction;
    closeConfirmModal();
    if (typeof action === "function") await action();
  });

  document.getElementById("confirm-alt").addEventListener("click", async () => {
    const action = confirmAltAction;
    closeConfirmModal();
    if (typeof action === "function") await action();
  });

  document.querySelectorAll("[data-close-confirm]").forEach((el) => {
    el.addEventListener("click", closeConfirmModal);
  });

  document.getElementById("product-hide-btn").addEventListener("click", async () => {
    const colId = document.getElementById("product-collection-id").value;
    const productId = document.getElementById("product-id").value;
    const product = findProduct(colId, productId);
    if (!product) return;
    const ok = await withSave(
      () => {
        product.archived = !product.archived;
      },
      `${product.archived ? "Hide" : "Unhide"} product ${product.title}`,
      { errorBanner: productModalStatus() }
    );
    if (ok) closeProductModal();
  });

  document.getElementById("product-delete-btn").addEventListener("click", () => {
    const colId = document.getElementById("product-collection-id").value;
    const productId = document.getElementById("product-id").value;
    const product = findProduct(colId, productId);
    if (product) requestDeleteProduct(colId, product);
  });

  document.getElementById("collection-copy-link").addEventListener("click", () => {
    const id = document.getElementById("collection-edit-id").value;
    if (id) copyDeepLink("collection", id, document.getElementById("collection-copy-link"));
  });

  document.getElementById("product-copy-link").addEventListener("click", () => {
    const id = document.getElementById("product-id").value;
    if (id) copyDeepLink("product", id, document.getElementById("product-copy-link"));
  });

  ["collection-deep-link", "product-deep-link"].forEach((id) => {
    document.getElementById(id).addEventListener("focus", (e) => e.target.select());
  });

  collectionsEl.addEventListener("click", async (e) => {
    if (e.target.closest("[data-drag-handle]")) return;

    const copyProductBtn = e.target.closest("[data-copy-product-link]");
    if (copyProductBtn) {
      e.stopPropagation();
      copyDeepLink("product", copyProductBtn.dataset.copyProductLink, copyProductBtn);
      return;
    }

    const copyCollectionBtn = e.target.closest("[data-copy-collection-link]");
    if (copyCollectionBtn) {
      e.stopPropagation();
      copyDeepLink(
        "collection",
        copyCollectionBtn.dataset.copyCollectionLink,
        copyCollectionBtn
      );
      return;
    }

    const archiveColBtn = e.target.closest("[data-archive-col]");
    if (archiveColBtn) {
      e.stopPropagation();
      const col = findCollection(archiveColBtn.dataset.archiveCol);
      if (!col) return;
      await withSave(() => {
        col.archived = !col.archived;
      }, `${col.archived ? "Hide" : "Unhide"} collection ${col.title}`);
      return;
    }

    const addProductBtn = e.target.closest("[data-add-product]");
    if (addProductBtn) {
      e.stopPropagation();
      openProductModal(addProductBtn.dataset.addProduct, null);
      return;
    }

    const archiveProductBtn = e.target.closest("[data-archive-product]");
    if (archiveProductBtn) {
      e.stopPropagation();
      const product = findProduct(
        archiveProductBtn.dataset.col,
        archiveProductBtn.dataset.archiveProduct
      );
      if (!product) return;
      await withSave(() => {
        product.archived = !product.archived;
      }, `${product.archived ? "Hide" : "Unhide"} product ${product.title}`);
      return;
    }

    const productRow = e.target.closest("[data-open-product]");
    if (productRow) {
      const product = findProduct(productRow.dataset.col, productRow.dataset.productId);
      if (product) openProductModal(productRow.dataset.col, product);
      return;
    }

    const collectionHead = e.target.closest("[data-open-collection]");
    if (collectionHead) {
      const col = findCollection(collectionHead.dataset.openCollection);
      if (col) openCollectionModal(col);
    }
  });

  productForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const statusEl = productModalStatus();
    setBanner(statusEl, "", "");

    const colId = document.getElementById("product-collection-id").value;
    const col = findCollection(colId);
    if (!col) {
      setBanner(
        statusEl,
        "Could not find that collection. Close this and try again.",
        "error"
      );
      return;
    }

    const title = document.getElementById("product-title").value.trim();
    if (!title) {
      setBanner(statusEl, "Add a product title to save.", "error");
      document.getElementById("product-title").focus();
      return;
    }

    const id = document.getElementById("product-id").value || uid("prd");
    document.getElementById("product-id").value = id;
    const payload = {
      id,
      title,
      description: document.getElementById("product-description").value.trim(),
      affiliateUrl: normalizeAffiliateUrl(
        document.getElementById("product-affiliate").value
      ),
      thumbnail: document.getElementById("product-thumbnail").value.trim(),
      images: [...galleryDraft],
      archived: false,
      order: 0,
    };

    const saveBtn = productForm.querySelector('button[type="submit"]');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
    }
    setBanner(statusEl, "Saving product…", "");

    const ok = await withSave(
      () => {
        const latest = findCollection(colId);
        if (!latest) throw new Error("Collection missing during save.");
        const existing = latest.products.find((p) => p.id === id);
        if (existing) {
          Object.assign(existing, {
            ...payload,
            archived: existing.archived,
            order: existing.order,
          });
        } else {
          payload.order = latest.products.length;
          latest.products.push(payload);
        }
      },
      `Save product ${payload.title}`,
      { errorBanner: statusEl }
    );

    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save product";
    }

    if (ok) closeProductModal();
  });

  document.getElementById("gallery-list").addEventListener("click", (e) => {
    const removeBtn = e.target.closest("[data-remove-gallery]");
    if (removeBtn) {
      galleryDraft.splice(Number(removeBtn.dataset.removeGallery), 1);
      renderGalleryDraft();
      return;
    }
    const editBtn = e.target.closest("[data-edit-gallery]");
    if (editBtn) {
      const index = Number(editBtn.dataset.editGallery);
      openCropper("gallery", {
        galleryIndex: index,
        path: galleryDraft[index],
      });
    }
  });

  document
    .getElementById("btn-crop-thumb")
    .addEventListener("click", () => openCropper("thumb"));
  document
    .getElementById("btn-crop-gallery")
    .addEventListener("click", () => openCropper("gallery"));
  document
    .getElementById("btn-pick-file")
    .addEventListener("click", () => cropFile.click());
  document.getElementById("btn-zoom-in").addEventListener("click", () => zoomByStep(1));
  document.getElementById("btn-zoom-out").addEventListener("click", () => zoomByStep(-1));
  cropZoomRange.addEventListener("input", zoomFromSlider);
  cropModal.querySelectorAll('input[name="crop-logo-mode"]').forEach((input) => {
    input.addEventListener("change", refreshLogoApplyState);
  });
  cropFile.addEventListener("change", () => {
    if (cropFile.files?.[0]) loadCropFile(cropFile.files[0]);
  });
  document.getElementById("btn-restore-default").addEventListener("click", () => {
    restoreDefaultImage().catch((err) => {
      console.error(err);
      setBanner(cropStatus, friendlyError(err), "error");
    });
  });
  document.getElementById("btn-apply-crop").addEventListener("click", () => {
    applyCrop().catch((err) => {
      console.error(err);
      const nice = friendlyError(err);
      setBanner(cropStatus, nice, "error");
      if (
        cropMode !== "hero" &&
        cropMode !== "favicon" &&
        cropMode !== "logo"
      ) {
        setBanner(productModalStatus(), nice, "error");
      }
      setBanner(appStatus, nice, "error");
    });
  });

  document.querySelectorAll("[data-close-product]").forEach((el) => {
    el.addEventListener("click", closeProductModal);
  });
  document.querySelectorAll("[data-close-crop]").forEach((el) => {
    el.addEventListener("click", closeCropper);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (cropModal.classList.contains("is-open")) closeCropper();
    else if (confirmModal.classList.contains("is-open")) closeConfirmModal();
    else if (collectionModal.classList.contains("is-open")) closeCollectionModal();
    else if (productModal.classList.contains("is-open")) closeProductModal();
  });

  if (sessionStorage.getItem(AUTH_KEY) === "1" && GitHub.getToken()) {
    unlockUI();
  } else {
    sessionStorage.removeItem(AUTH_KEY);
  }
})();
