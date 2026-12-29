# Sabari's Karthikeyan Naturals — Shop Website

A 100% static, bilingual (**English & Telugu**) storefront for **Sabari's Karthikeyan Naturals** (A. Konduru, NTR District, Andhra Pradesh). No server, database, or build step is required.

## Pages

- `index.html` — Customer-facing storefront (catalog, search, category filter, product details, WhatsApp cart & checkout).
- `admin.html` — Static Shop Admin panel (manage prices, add/edit/delete products, upload product photos, edit categories, FAQ, and shop/FSSAI details, and publish directly to GitHub Pages).

## Project Structure

| Path | Purpose |
|---|---|
| `index.html` | Main storefront |
| `admin.html` | Admin dashboard (not linked from `index.html`) |
| `css/styles.css` | Storefront styles |
| `css/admin.css` | Admin dashboard styles |
| `js/config.js` | Shop contact, WhatsApp number, address, map, FSSAI details |
| `js/products.js` | Categories, products, prices, pack sizes, descriptions, FAQ |
| `js/i18n.js` | English and Telugu UI translations |
| `js/app.js` | Storefront logic, cart, and WhatsApp order builder |
| `js/admin.js` | Admin editor, image resizer, and GitHub API publisher |
| `images/products/` | Product photos (`4:3`, `640×480` JPG) |
| `.nojekyll` | Tells GitHub Pages to serve files directly without Jekyll |

## How Ordering Works

1. Customers pick pack sizes (`500g/ml` to `25kg/L` or `Custom`) and add items to their cart (saved in browser `localStorage`).
2. At checkout, they choose **Offline Shop Pickup**, **Home Delivery**, or **Cargo / Parcel Logistics**.
3. Clicking **Order on WhatsApp** opens WhatsApp pre-filled with the order to `+91 63015 53890`. **The shop receives the order only after the customer presses Send.**

## Hosting on GitHub Pages

1. Push the contents of `web-app/` (or the full repo) to GitHub.
2. Open your repository on GitHub → **Settings** → **Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)` (if `web-app/` contents are at the root) or configure your publishing folder, then click **Save**.
4. Your site will be live at `https://<username>.github.io/<repo-name>/` and your admin panel at `https://<username>.github.io/<repo-name>/admin.html`.

## Using the Admin Page (`admin.html`)

1. Open `admin.html` in your browser.
2. Go to **GitHub Publish Setup**:
   - Enter your GitHub repository (`owner/repo`), branch (`main`), and folder prefix (`web-app/` if `web-app` is a subfolder, or leave blank if `index.html` is at repo root).
   - Paste a Fine-Grained GitHub Personal Access Token with **Contents: Read and write** permission for this repository (saved only in your browser's `localStorage`).
3. Edit prices inline, add/edit/delete products, upload photos, or update FAQ & Shop/FSSAI details.
4. Click **Publish Live to GitHub** — GitHub Pages rebuilds and updates the live store in ~30–60 seconds.
   - *Manual fallback:* Click **Download JS Files** to export `products.js` and `config.js` and upload them manually.

## Pre-Launch Checklist

- [ ] Confirm all rates, pack sizes, and product descriptions with the shop owner.
- [ ] Add the 14-digit FSSAI registration number in `admin.html` (or `js/config.js`) once issued.
- [ ] Confirm organic certification wording (NPOP / PGS-India / small-producer exemption).
- [ ] Test **Get directions** and **Order on WhatsApp** on a mobile phone.
- [ ] Replace any remaining stand-in photos (e.g., `idli-mix-sajja`, `idli-mix-oodalu`, `kandi-podi`, `karivepaku-podi`) with real shop photos if desired.
