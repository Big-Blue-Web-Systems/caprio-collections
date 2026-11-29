/** Load and normalize collections data */
(function (global) {
  function sortByOrder(items) {
    return [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  function normalize(raw) {
    const collections = Array.isArray(raw?.collections) ? raw.collections : [];
    return {
      collections: sortByOrder(
        collections.map((col, i) => ({
          id: col.id || uid("col"),
          title: col.title || "Untitled",
          archived: Boolean(col.archived),
          order: col.order ?? i,
          products: sortByOrder(
            (Array.isArray(col.products) ? col.products : []).map((p, j) => ({
              id: p.id || uid("prd"),
              title: p.title || "Untitled product",
              description: p.description || "",
              affiliateUrl: p.affiliateUrl || "",
              thumbnail: p.thumbnail || "",
              images: Array.isArray(p.images) ? p.images.filter(Boolean) : [],
              archived: Boolean(p.archived),
              order: p.order ?? j,
            }))
          ),
        }))
      ),
    };
  }

  function publicView(data) {
    return {
      collections: data.collections
        .filter((c) => !c.archived)
        .map((c) => ({
          ...c,
          products: c.products.filter((p) => !p.archived),
        }))
        .filter((c) => c.products.length > 0),
    };
  }

  async function loadStore() {
    const url = assetUrl(SITE.dataPath);
    const res = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`Failed to load data (${res.status})`);
    const raw = await res.json();
    return normalize(raw);
  }

  global.Store = { normalize, publicView, loadStore, sortByOrder };
})(window);
