# Sabari's Karthikeyan Naturals — Shop Website

A 100% static, bilingual (**English & Telugu**) storefront for **Sabari's Karthikeyan Naturals** (A. Konduru, NTR District, Andhra Pradesh). No server, database, or build step is required.

## Pages

- `index.html` — Customer-facing storefront (catalog, search, category filter, product details, WhatsApp cart & checkout).
- `admin.html` — Static Shop Admin panel (manage prices, add/edit/delete products, upload product photos, edit categories, FAQ, and shop/FSSAI details, autosave local drafts, and publish atomically to GitHub Pages).

## Project Structure

| Path | Purpose |
|---|---|
| `index.html` | Main storefront |
| `admin.html` | Admin dashboard (not linked from `index.html`) |
| `css/styles.css` | Storefront styles |
| `css/admin.css` | Admin dashboard styles |
| `data/shop.json` | Shop contact, WhatsApp number, address, map, FSSAI details |
| `data/categories.json` | Product categories and thumbnails |
| `data/products.json` | Products, prices, units, pack sizes, descriptions, keywords |
| `data/faq.json` | Frequently asked questions (English & Telugu) |
| `js/data-loader.js` | Shared asynchronous JSON loader with cache revalidation & validation |
| `js/i18n.js` | English and Telugu UI translations |
| `js/app.js` | Storefront logic, cart sync/validation, pricing, and WhatsApp order builder |
| `js/admin.js` | Admin editor, draft recovery, image resizer, and atomic GitHub Git Data API publisher |
| `js/admin-auth.js` | Client-side PBKDF2-SHA-256 password lock, 30-min inactivity timeout, and session state |
| `tools/hash-password.html` | Local browser utility to generate a salted PBKDF2-SHA-256 hash for `js/admin-auth.js` |
| `images/products/` | Product photos (`4:3`, `640×480` JPG) |
| `.nojekyll` | Tells GitHub Pages to serve files directly without Jekyll |

## How Ordering Works

1. Customers pick pack sizes (`500g/ml` to `25kg/L` or `Custom`) and add items to their cart (saved in browser `localStorage` and synced against the latest catalog on load).
2. At checkout, they choose **Offline Shop Pickup**, **Home Delivery**, or **Cargo / Parcel Logistics**.
3. Clicking **Order on WhatsApp** opens WhatsApp pre-filled with the order to `+91 63015 53890`. **The shop receives the order only after the customer presses Send.**

## Hosting on GitHub Pages

1. Push the contents of `web-app/` (or the full repo) to GitHub.
2. Open your repository on GitHub → **Settings** → **Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)` (if `web-app/` contents are at the root) or configure your publishing folder, then click **Save**.
4. Your site will be live at `https://<username>.github.io/<repo-name>/` and your admin panel at `https://<username>.github.io/<repo-name>/admin.html`.

## Using the Admin Page (`admin.html`)

> **Security Note:** `admin.html` uses a lightweight client-side password lock (`js/admin-auth.js`) with salted PBKDF2-SHA-256 hashing and a 30-minute inactivity timeout. Because this is a 100% static GitHub Pages site, this is a **bypassable client-side privacy lock** (anyone inspecting the static source or browser DevTools can bypass it), **not** real server-side authentication or authorization. To set your own password, open `tools/hash-password.html` locally in your browser, generate a hash snippet, and paste it into `js/admin-auth.js`.

1. Open `admin.html` in your browser and enter the admin password.
2. Go to **GitHub Publish Setup**:
   - Enter your GitHub repository (`owner/repo`), branch (`main`), and folder prefix (`web-app/` if `web-app` is a subfolder, or leave blank if `index.html` is at repo root).
   - Paste a Fine-Grained GitHub Personal Access Token with **Contents: Read and write** permission for this repository (stored only in your browser's `sessionStorage` and cleared on logout or 30-minute inactivity expiry).
3. Edit prices inline, add/edit/delete products, upload photos, or update FAQ & Shop/FSSAI details. Edits autosave locally as drafts until published or discarded.
4. Click **Publish Live to GitHub** — all changed JSON files and photos are committed in a **single atomic Git commit**, and the status bar tracks commit success and GitHub Pages deployment.
   - *Manual fallback:* Click **Export All Data** to download `products.json`, `categories.json`, `faq.json`, `shop.json`, and any pending product images.
