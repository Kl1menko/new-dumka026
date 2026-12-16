import { index, layout, prefix, route } from "@react-router/dev/routes";

// Ті самі сторінки працюють двома мовами: /cart українською, /en/cart англійською.
const shop = (lang) => [
  index("routes/home.jsx", { id: `${lang}-home` }),
  route("collections/:handle", "routes/collection.jsx", { id: `${lang}-collection` }),
  route("products/:handle", "routes/product.jsx", { id: `${lang}-product` }),
  route("search", "routes/search.jsx", { id: `${lang}-search` }),
  route("fitting", "routes/fitting.jsx", { id: `${lang}-fitting` }),
  route("cart", "routes/cart.jsx", { id: `${lang}-cart` }),
  route("checkout", "routes/checkout.jsx", { id: `${lang}-checkout` }),
  route("checkout/:id", "routes/order.jsx", { id: `${lang}-order` }),
  route("checkout/:id/return", "routes/order-return.js", { id: `${lang}-order-return` }),
  route("wishlist", "routes/wishlist.jsx", { id: `${lang}-wishlist` }),
  route("quick/:handle", "routes/quick.js", { id: `${lang}-quick` }),
  route("viewed", "routes/viewed.js", { id: `${lang}-viewed` }),
  // Ті самі адреси, що на старому сайті: /pages/stories і /pages/<колекція>.
  route("pages/stories", "routes/stories.jsx", { id: `${lang}-stories` }),
  route("pages/:slug", "routes/story.jsx", { id: `${lang}-story` }),
];

export default [
  ...shop("uk"),
  ...prefix("en", shop("en")),
  route("uploads/:name", "routes/upload-file.js"),
  route("robots.txt", "routes/robots.js"),
  route("sitemap.xml", "routes/sitemap.js"),
  route("api/np", "routes/api/np.js"),
  route("api/hutko", "routes/api/hutko.js"),
  route("admin/login", "routes/admin/login.jsx"),
  route("admin/logout", "routes/admin/logout.js"),
  layout("routes/admin/layout.jsx", [
    route("admin", "routes/admin/index.js"),
    route("admin/products", "routes/admin/products.jsx"),
    route("admin/products/:id", "routes/admin/product.jsx"),
    route("admin/upload", "routes/admin/upload.js"),
    route("admin/video", "routes/admin/video.js"),
    route("admin/import", "routes/admin/import.jsx"),
    route("admin/home", "routes/admin/home.jsx"),
    route("admin/collections", "routes/admin/collections.jsx"),
    route("admin/collections/:id", "routes/admin/collection.jsx"),
    route("admin/product-search", "routes/admin/product-search.js"),
    route("admin/search", "routes/admin/search.jsx"),
    route("admin/grid", "routes/admin/grid.jsx"),
    route("admin/fittings", "routes/admin/fittings.jsx"),
    route("admin/orders", "routes/admin/orders.jsx"),
    route("admin/stories", "routes/admin/stories.jsx"),
    route("admin/stories/:id", "routes/admin/story.jsx"),
    route("admin/looks", "routes/admin/looks.jsx"),
    route("admin/looks/:id", "routes/admin/look.jsx"),
    route("admin/account", "routes/admin/account.jsx"),
  ]),
];
