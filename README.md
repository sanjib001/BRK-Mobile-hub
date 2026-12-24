# BRK Mobile Hub

Storefront for BRK Mobile Hub, Bhurigaun Bazar. Plain HTML, CSS and JavaScript with no build step: open `index.html`, or upload the folder to any static host.

- `js/data.js`: products, prices, trade-in values, repair prices, delivery fees, EMI terms and discount codes. Items marked `sample: true` are placeholders.
- `img/`: product images, named `<product id>-<colour number>-<view>.webp`. Views: `pair`, `front` and `cam` for phones, `one` for everything else. These are 3D renders; replace a file with a real photo under the same name to swap it. The two service photos load from Unsplash.
- `js/app.js`: pages, cart and forms.

Orders and repair bookings are saved only in the customer's browser. They reach the shop when the customer sends them on WhatsApp. There is no payment gateway or server yet.
