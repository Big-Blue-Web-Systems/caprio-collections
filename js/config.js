/** Site config — GitHub Pages under /caprio-collections/ */
(function (global) {
  const isProjectPages = window.location.pathname.startsWith("/caprio-collections");
  const base = isProjectPages ? "/caprio-collections" : "";

  global.SITE = {
    base,
    owner: "Big-Blue-Web-Systems",
    repo: "caprio-collections",
    branch: "main",
    dataPath: "data/collections.json",
    copyPath: "data/site-copy.json",
    // SHA-256 of the admin username
    adminPassHash:
      "40d9ef3716011dc2d16ec14781cd11fcecaf95c7cb21b40da8b41732d022e92d",
  };

  global.assetUrl = function assetUrl(rel) {
    if (!rel) return "";
    if (/^https?:\/\//i.test(rel)) return rel;
    const clean = String(rel).replace(/^\.\//, "").replace(/^\//, "");
    return `${global.SITE.base}/${clean}`;
  };

  global.uid = function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
  };

  global.hashPassphrase = async function hashPassphrase(value) {
    const enc = new TextEncoder().encode(value);
    const buf = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  };
})(window);
