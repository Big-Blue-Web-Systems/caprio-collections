(function () {
  const AUTH_KEY = "caprio_admin_unlocked";

  const loginPanel = document.getElementById("login-panel");
  const adminApp = document.getElementById("admin-app");
  const loginForm = document.getElementById("login-form");
  const loginStatus = document.getElementById("login-status");
  const tokenForm = document.getElementById("token-form");
  const tokenStatus = document.getElementById("token-status");
  const appStatus = document.getElementById("app-status");
  const collectionsEl = document.getElementById("collections-admin");

  const productModal = document.getElementById("product-modal");
  const productForm = document.getElementById("product-form");
  const cropModal = document.getElementById("crop-modal");
  const cropImage = document.getElementById("crop-image");
  const cropFile = document.getElementById("crop-file");

  let state = { collections: [] };
  let cropper = null;
  let cropMode = null; // 'thumb' | 'gallery'
  let galleryDraft = [];

  function setBanner(el, message, type) {
    if (!message) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = message;
    el.className = `status-banner ${type || ""}`;
    el.classList.remove("hidden");
  }

  function requireToken() {
    if (!GitHub.getToken()) {
      throw new Error("Add a GitHub PAT before saving changes.");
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
    refreshTokenUI();
    loadData();
  }

  function lockUI() {
    sessionStorage.removeItem(AUTH_KEY);
    GitHub.clearToken();
    adminApp.classList.add("hidden");
    loginPanel.classList.remove("hidden");
  }

  function refreshTokenUI() {
    const has = Boolean(GitHub.getToken());
    document.getElementById("gh-token").value = has ? "••••••••••••••••" : "";
    setBanner(
      tokenStatus,
      has ? "Token loaded for this session." : "No token set yet.",
      has ? "ok" : ""
    );
  }

  async function loadData() {
    try {
      state = await Store.loadStore();
      renderCollections();
      setBanner(appStatus, "", "");
    } catch (err) {
      console.error(err);
      setBanner(appStatus, err.message, "error");
    }
  }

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
            <div class="product-admin" data-product-id="${p.id}">
              <div class="product-admin__thumb">
                <img src="${assetUrl(p.thumbnail)}" alt="" />
              </div>
              <div class="product-admin__meta">
                <strong>${escapeHtml(p.title)}</strong>
                <span>${p.archived ? "Archived · " : ""}${escapeHtml(p.affiliateUrl || "No affiliate link")}</span>
              </div>
              <div class="product-admin__actions">
                <button class="btn btn-ghost btn-sm" type="button" data-move-product="up" data-id="${p.id}" data-col="${col.id}">↑</button>
                <button class="btn btn-ghost btn-sm" type="button" data-move-product="down" data-id="${p.id}" data-col="${col.id}">↓</button>
                <button class="btn btn-secondary btn-sm" type="button" data-edit-product="${p.id}" data-col="${col.id}">Edit</button>
                <button class="btn btn-ghost btn-sm" type="button" data-archive-product="${p.id}" data-col="${col.id}">${p.archived ? "Unarchive" : "Archive"}</button>
                <button class="btn btn-danger btn-sm" type="button" data-delete-product="${p.id}" data-col="${col.id}">Delete</button>
              </div>
            </div>`
          )
          .join("");

        return `
          <section class="collection-admin" data-collection-id="${col.id}">
            <div class="collection-admin__head">
              <div>
                <h3>${escapeHtml(col.title)} ${col.archived ? '<span class="chip archived">Archived</span>' : ""}</h3>
              </div>
              <div class="form-actions">
                <button class="btn btn-ghost btn-sm" type="button" data-move-col="up" data-col="${col.id}">↑</button>
                <button class="btn btn-ghost btn-sm" type="button" data-move-col="down" data-col="${col.id}">↓</button>
                <button class="btn btn-secondary btn-sm" type="button" data-rename-col="${col.id}">Rename</button>
                <button class="btn btn-ghost btn-sm" type="button" data-archive-col="${col.id}">${col.archived ? "Unarchive" : "Archive"}</button>
                <button class="btn btn-primary btn-sm" type="button" data-add-product="${col.id}">Add product</button>
                <button class="btn btn-danger btn-sm" type="button" data-delete-col="${col.id}">Delete</button>
              </div>
            </div>
            ${productRows || '<p class="empty-state" style="margin:0;border:0;border-radius:0">No products yet.</p>'}
          </section>`;
      })
      .join("");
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

  function moveItem(list, id, direction) {
    const idx = list.findIndex((item) => item.id === id);
    if (idx < 0) return false;
    const target = direction === "up" ? idx - 1 : idx + 1;
    if (target < 0 || target >= list.length) return false;
    const copy = Store.sortByOrder(list);
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    reindex(copy);
    list.length = 0;
    list.push(...copy);
    return true;
  }

  async function withSave(action, message) {
    try {
      await action();
      await persist(message);
      renderCollections();
    } catch (err) {
      console.error(err);
      setBanner(appStatus, err.message, "error");
    }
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
    document.getElementById("product-thumb-preview").src = product?.thumbnail
      ? assetUrl(product.thumbnail)
      : "";
    galleryDraft = [...(product?.images || [])];
    renderGalleryDraft();
    document.getElementById("product-modal-title").textContent = product
      ? "Edit product"
      : "New product";
    productModal.classList.add("is-open");
    productModal.setAttribute("aria-hidden", "false");
  }

  function closeProductModal() {
    productModal.classList.remove("is-open");
    productModal.setAttribute("aria-hidden", "true");
  }

  function renderGalleryDraft() {
    const el = document.getElementById("gallery-list");
    el.innerHTML = galleryDraft
      .map(
        (src, i) => `
        <div style="position:relative;width:72px;height:72px">
          <img src="${assetUrl(src)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px" />
          <button type="button" data-remove-gallery="${i}" class="btn btn-danger btn-sm" style="position:absolute;top:-6px;right:-6px;padding:0.15rem 0.4rem">×</button>
        </div>`
      )
      .join("");
  }

  function openCropper(mode) {
    cropMode = mode;
    destroyCropper();
    cropImage.removeAttribute("src");
    document.getElementById("btn-apply-crop").disabled = true;
    cropModal.classList.add("is-open");
    cropModal.setAttribute("aria-hidden", "false");
    cropFile.value = "";
    cropFile.click();
  }

  function destroyCropper() {
    if (cropper) {
      cropper.destroy();
      cropper = null;
    }
  }

  function closeCropper() {
    destroyCropper();
    cropModal.classList.remove("is-open");
    cropModal.setAttribute("aria-hidden", "true");
    cropMode = null;
  }

  function loadCropFile(file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    destroyCropper();
    cropImage.onload = () => {
      cropper = new Cropper(cropImage, {
        aspectRatio: 1,
        viewMode: 1,
        autoCropArea: 1,
        background: false,
      });
      document.getElementById("btn-apply-crop").disabled = false;
      URL.revokeObjectURL(url);
    };
    cropImage.src = url;
  }

  async function applyCrop() {
    if (!cropper || !cropMode) return;
    requireToken();

    const canvas = cropper.getCroppedCanvas({
      width: 1000,
      height: 1000,
      imageSmoothingQuality: "high",
    });

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88)
    );
    if (!blob) throw new Error("Could not create cropped image");

    const productId =
      document.getElementById("product-id").value || uid("prd");
    if (!document.getElementById("product-id").value) {
      document.getElementById("product-id").value = productId;
    }

    const filename =
      cropMode === "thumb"
        ? `thumb-${Date.now()}.jpg`
        : `gallery-${Date.now()}.jpg`;
    const path = `assets/products/${productId}/${filename}`;

    setBanner(appStatus, "Uploading image…", "");
    await GitHub.uploadBlob(path, blob, `Upload ${filename}`);

    if (cropMode === "thumb") {
      document.getElementById("product-thumbnail").value = path;
      document.getElementById("product-thumb-preview").src = assetUrl(path);
    } else {
      galleryDraft.push(path);
      renderGalleryDraft();
    }

    setBanner(appStatus, "Image uploaded.", "ok");
    closeCropper();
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
    const value = document.getElementById("passphrase").value;
    const hash = await hashPassphrase(value);
    if (hash !== SITE.adminPassHash) {
      setBanner(loginStatus, "Incorrect passphrase.", "error");
      return;
    }
    setBanner(loginStatus, "", "");
    unlockUI();
  });

  tokenForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("gh-token");
    const raw = input.value.trim();
    if (!raw || raw.startsWith("••")) {
      setBanner(tokenStatus, "Enter a new token.", "error");
      return;
    }
    GitHub.setToken(raw);
    try {
      const user = await GitHub.verifyToken();
      setBanner(
        tokenStatus,
        `Authenticated as ${user.login}. Ready to save.`,
        "ok"
      );
      input.value = "••••••••••••••••";
    } catch (err) {
      GitHub.clearToken();
      setBanner(tokenStatus, err.message, "error");
    }
  });

  document.getElementById("btn-clear-token").addEventListener("click", () => {
    GitHub.clearToken();
    refreshTokenUI();
  });

  document.getElementById("btn-logout").addEventListener("click", lockUI);
  document.getElementById("btn-reload").addEventListener("click", loadData);

  document
    .getElementById("btn-add-collection")
    .addEventListener("click", async () => {
      const title = prompt("Collection title?");
      if (!title) return;
      await withSave(() => {
        state.collections.push({
          id: uid("col"),
          title: title.trim(),
          archived: false,
          order: state.collections.length,
          products: [],
        });
        reindex(Store.sortByOrder(state.collections));
      }, `Add collection: ${title.trim()}`);
    });

  collectionsEl.addEventListener("click", async (e) => {
    const t = e.target.closest("button");
    if (!t) return;

    if (t.dataset.renameCol) {
      const col = findCollection(t.dataset.renameCol);
      if (!col) return;
      const title = prompt("Rename collection", col.title);
      if (!title || title.trim() === col.title) return;
      await withSave(() => {
        col.title = title.trim();
      }, `Rename collection to ${title.trim()}`);
      return;
    }

    if (t.dataset.archiveCol) {
      const col = findCollection(t.dataset.archiveCol);
      if (!col) return;
      await withSave(() => {
        col.archived = !col.archived;
      }, `${col.archived ? "Archive" : "Unarchive"} collection ${col.title}`);
      return;
    }

    if (t.dataset.deleteCol) {
      const col = findCollection(t.dataset.deleteCol);
      if (!col) return;
      if (!confirm(`Delete collection “${col.title}” and its products?`)) return;
      await withSave(() => {
        state.collections = state.collections.filter((c) => c.id !== col.id);
        reindex(state.collections);
      }, `Delete collection ${col.title}`);
      return;
    }

    if (t.dataset.moveCol) {
      await withSave(() => {
        moveItem(state.collections, t.dataset.col, t.dataset.moveCol);
      }, "Reorder collections");
      return;
    }

    if (t.dataset.addProduct) {
      openProductModal(t.dataset.addProduct, null);
      return;
    }

    if (t.dataset.editProduct) {
      const product = findProduct(t.dataset.col, t.dataset.editProduct);
      if (product) openProductModal(t.dataset.col, product);
      return;
    }

    if (t.dataset.archiveProduct) {
      const product = findProduct(t.dataset.col, t.dataset.archiveProduct);
      if (!product) return;
      await withSave(() => {
        product.archived = !product.archived;
      }, `${product.archived ? "Archive" : "Unarchive"} product ${product.title}`);
      return;
    }

    if (t.dataset.deleteProduct) {
      const col = findCollection(t.dataset.col);
      const product = findProduct(t.dataset.col, t.dataset.deleteProduct);
      if (!col || !product) return;
      if (!confirm(`Delete product “${product.title}”?`)) return;
      await withSave(() => {
        col.products = col.products.filter((p) => p.id !== product.id);
        reindex(col.products);
      }, `Delete product ${product.title}`);
      return;
    }

    if (t.dataset.moveProduct) {
      const col = findCollection(t.dataset.col);
      if (!col) return;
      await withSave(() => {
        moveItem(col.products, t.dataset.id, t.dataset.moveProduct);
      }, "Reorder products");
    }
  });

  productForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const colId = document.getElementById("product-collection-id").value;
    const col = findCollection(colId);
    if (!col) return;

    const id = document.getElementById("product-id").value || uid("prd");
    const payload = {
      id,
      title: document.getElementById("product-title").value.trim(),
      description: document.getElementById("product-description").value.trim(),
      affiliateUrl: document.getElementById("product-affiliate").value.trim(),
      thumbnail: document.getElementById("product-thumbnail").value.trim(),
      images: [...galleryDraft],
      archived: false,
      order: 0,
    };

    await withSave(() => {
      const existing = col.products.find((p) => p.id === id);
      if (existing) {
        Object.assign(existing, {
          ...payload,
          archived: existing.archived,
          order: existing.order,
        });
      } else {
        payload.order = col.products.length;
        col.products.push(payload);
      }
    }, `Save product ${payload.title}`);

    closeProductModal();
  });

  document.getElementById("gallery-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-gallery]");
    if (!btn) return;
    galleryDraft.splice(Number(btn.dataset.removeGallery), 1);
    renderGalleryDraft();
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
  cropFile.addEventListener("change", () => {
    if (cropFile.files?.[0]) loadCropFile(cropFile.files[0]);
  });
  document.getElementById("btn-apply-crop").addEventListener("click", () => {
    applyCrop().catch((err) => {
      console.error(err);
      setBanner(appStatus, err.message, "error");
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
    else if (productModal.classList.contains("is-open")) closeProductModal();
  });

  if (sessionStorage.getItem(AUTH_KEY) === "1") {
    unlockUI();
  }
})();
