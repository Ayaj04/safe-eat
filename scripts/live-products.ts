import { Products } from "../src/api/providers.js";
const adapter = new Products(
  process.env.OFF_USER_AGENT ??
    "SafeEat/1.0 (+https://github.com/Sanjivani-University-SET/2026-2027-SET-Safe-Eat)",
);
const products = await adapter.search(process.argv[2] ?? "oat biscuits");
console.log(
  JSON.stringify(
    {
      source: "LIVE Open Food Facts",
      count: products.length,
      withIngredients: products.filter((p) => p.ingredients).length,
      fetchedAt: products[0]?.fetchedAt,
    },
    null,
    2,
  ),
);
