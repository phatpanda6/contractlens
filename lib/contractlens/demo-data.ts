export function demoVersion(url: unknown) {
  if (url === "/api/demo/products/v1") return "v1";
  if (url === "/api/demo/products/v2") return "v2";
  return null;
}

export const demoProductV1 = {
  id: "p_123",
  title: "Nike Hoodie",
  price: 89.99,
  inStock: true,
};

export const demoProductV2 = {
  id: "p_123",
  name: "Nike Hoodie",
  price: "89.99",
  inStock: true,
};
