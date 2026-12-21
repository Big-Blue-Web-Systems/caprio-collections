# Caprio Collections

Static affiliate collections site hosted on GitHub Pages. No database — products live in `data/collections.json` and images under `assets/products/`.

> The repo is **public** so GitHub Pages works on the org’s current plan. Public visitors only see the site; admin writes still require a signed-in session.

## Live URLs

- Public site: https://capriocollections.com/
- Admin: https://capriocollections.com/admin/

(GitHub Pages fallback: https://big-blue-web-systems.github.io/caprio-collections/)

## Deep links

Product links open that product and scroll to its collection, with the collection expanded:

- Product: https://capriocollections.com/?product=prd_cast_iron
- Collection: https://capriocollections.com/?collection=col_home

In admin, use **Copy Shareable Link** on a collection or product to copy its link.

## Admin access

Sign in at `/admin/` with the shared username and a fine-grained GitHub PAT for this repo (**Contents: Read and write**). Session credentials stay in `sessionStorage` for that browser tab only.

After saving, GitHub Pages usually refreshes within a minute or two.

## Local preview

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080/
