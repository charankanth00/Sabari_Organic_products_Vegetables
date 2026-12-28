# Sabari's Karthikeyan Naturals - shop website

A static site: no server, database or build step. Double-click `index.html` to open it.

## What to edit

| To change | File |
|---|---|
| Prices, pack sizes, products, variety names, descriptions, FAQ | `js/products.js` |
| WhatsApp number, address, map, delivery charge and minimum, FSSAI number | `js/config.js` |
| Screen text in English and Telugu | `js/i18n.js` |
| A product photo | replace `images/products/<product-id>.jpg` (4:3, about 640x480) |

## Put it online

Upload the whole `web-app` folder to any static host, for example Netlify, GitHub Pages or Hostinger.

## How ordering works

The cart is saved in the customer's browser. "Order on WhatsApp" opens WhatsApp with the order typed
to 91 63015 53890. **The shop receives it only after the customer presses Send.** Orders are not stored
anywhere else.

## Check before going live

- [ ] Rates, pack sizes and variety names are demo values. Confirm them with the shop owner.
- [ ] Product descriptions were not taken from the recording. The owner should read them.
- [ ] FSSAI: the site says "registration applied". Add the 14-digit number in `js/config.js` once issued.
- [ ] "Organic" wording: confirm the certification (NPOP or PGS-India) or the small-producer exemption that applies.
- [ ] Map: put the shop's exact `latitude,longitude` in `mapsQuery`, and test "Get directions" on a phone.
- [ ] Replace the stand-in photos with real shop photos. Many current ones have licences that require credit; `credits.html` lists them but is no longer linked from the site.
