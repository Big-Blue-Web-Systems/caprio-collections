/** GitHub Contents API helpers — token stays in sessionStorage only */
(function (global) {
  const TOKEN_KEY = "caprio_gh_pat";
  const API = "https://api.github.com";

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (token) sessionStorage.setItem(TOKEN_KEY, token.trim());
    else sessionStorage.removeItem(TOKEN_KEY);
  }

  function clearToken() {
    sessionStorage.removeItem(TOKEN_KEY);
  }

  async function request(path, options = {}) {
    const token = getToken();
    if (!token) throw new Error("GitHub token required");

    const res = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(options.headers || {}),
      },
    });

    if (!res.ok) {
      let detail = res.statusText;
      try {
        const body = await res.json();
        detail = body.message || detail;
      } catch (_) {}
      throw new Error(`GitHub API: ${detail}`);
    }

    if (res.status === 204) return null;
    return res.json();
  }

  function toBase64(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        const base64 = String(dataUrl).split(",")[1];
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async function getFile(path) {
    const { owner, repo, branch } = SITE;
    const encoded = path
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    try {
      return await request(
        `/repos/${owner}/${repo}/contents/${encoded}?ref=${branch}`
      );
    } catch (err) {
      if (String(err.message).includes("Not Found")) return null;
      throw err;
    }
  }

  async function putFile(path, contentBase64, message, sha) {
    const { owner, repo, branch } = SITE;
    const encoded = path
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    const body = {
      message,
      content: contentBase64,
      branch,
    };
    if (sha) body.sha = sha;
    return request(`/repos/${owner}/${repo}/contents/${encoded}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async function deleteFile(path, message, sha) {
    const { owner, repo, branch } = SITE;
    const encoded = path
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    return request(`/repos/${owner}/${repo}/contents/${encoded}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, sha, branch }),
    });
  }

  async function saveJson(path, data, message) {
    const existing = await getFile(path);
    const json = JSON.stringify(data, null, 2) + "\n";
    return putFile(path, toBase64(json), message, existing?.sha);
  }

  async function uploadBlob(path, blob, message) {
    const existing = await getFile(path);
    const content = await blobToBase64(blob);
    return putFile(path, content, message, existing?.sha);
  }

  async function verifyToken() {
    const data = await request("/user");
    return data;
  }

  global.GitHub = {
    getToken,
    setToken,
    clearToken,
    getFile,
    putFile,
    deleteFile,
    saveJson,
    uploadBlob,
    blobToBase64,
    verifyToken,
  };
})(window);
