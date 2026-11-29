# Caprio Collections

Static affiliate collections site hosted on GitHub Pages. No database — products live in `data/collections.json` and images under `assets/products/`.

> The repo is **public** so GitHub Pages works on the org’s current plan. Public visitors only see the site; admin writes still require a signed-in session.

## Live URLs

- Public site: https://big-blue-web-systems.github.io/caprio-collections/
- Admin: https://big-blue-web-systems.github.io/caprio-collections/admin/

## Admin access

1. Open `/admin/`
2. **Username:** `[redacted]`
3. **Password:** a fine-grained GitHub PAT limited to this repo with **Contents: Read and write**
4. Credentials stay in `sessionStorage` for that browser tab only

After saving, GitHub Pages usually refreshes within a minute or two.

## Local preview

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080/
