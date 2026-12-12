# Curated knowledge seed and limitations

Version: **2026.12.12-1**, rule version **1.0.0**. The seed is intentionally small and auditable. It is not an exhaustive clinical or regulatory allergen ontology. Unknown rare ingredients are not automatically classified as harmful. A relevant ambiguous derivative gives Caution; an exact confirmed alias for a selected allergy gives Danger; trace/shared equipment evidence gives Caution. Strongest risk wins.

Source references checked during implementation:

- [FARE milk guidance](https://www.foodallergy.org/living-food-allergy/food-allergy-essentials/common-allergens/milk): milk-derived whey/casein and recognizable dairy ingredients.
- [FARE allergen avoidance reference](https://www.foodallergy.org/sites/default/files/2020-11/FARE_TipsForAvoiding-110920.pdf): representative major-family aliases and derivatives. Its US legal framing is **not** used to assert Indian labeling requirements.
- [FAACT milk guidance](https://www.foodallergyawareness.org/food-allergy-and-anaphylaxis/food-allergens/milk): casein/whey derivatives, supporting milk-family examples.
- Literal common names for egg, peanut/groundnut, named tree nuts, soy/soya, wheat/semolina, gluten grains, fish, crustaceans and sesame/tahini are grouped in `dataset.ts`. Coconut is not in the tree-nut group; coconut milk and other clearly named plant milks do not imply dairy milk.
- Devanagari aliases are an initial bilingual engineering seed (e.g. दूध, मूंगफली, शेंगदाणे, गेहूँ, तिल), requiring independent language/allergy-domain review before research or public safety claims. Do not represent these translations as an evaluated multilingual lexicon.

Tentative meanings (`lecithin`, `natural flavor`, `modified starch`, generic protein, `nuts`) are kept separately from confirmed aliases and never promoted from ambiguity to confirmed allergy evidence. One-character edit suggestions are Caution only. Custom user items have exact matching and an explicit incomplete-mapping warning. Negative claims are not positive ingredient declarations and cannot hide a separately listed positive match.

Normalization: Unicode NFKC, English case-folding, whitespace and underscore normalization, Unicode letter/mark boundaries. Section parser recognizes English ingredients/contains/traces/shared-facility/nutrition headings and selected Devanagari ingredient headings. Devanagari **warning phrases are not comprehensively recognized**, so users should put those warnings in the dedicated editable fields. Unrecognized source languages and multilingual inflection remain limitations. Quantities in text are retained, never used to invent composition values.

Dietary rules are conservative examples, not a certified vegetarian/vegan/gluten-free classifier. Generic flavourings, enzymes, emulsifiers, starches and oats can leave a restriction unresolved. No medical threshold or sensitivity setting weakens a confirmed allergy. Safe means only “No selected allergen detected in the available label information,” never guaranteed suitability.

Expansion workflow: propose a term with authoritative source, language, family, exact/ambiguous classification, boundary examples and counterexamples; have a domain reviewer approve; add positive/negative/trace fixtures; increment dataset version; run all tests and independent evaluation. Never add hundreds of generated synonyms without review. Old analyses keep their original versions. No Indian labeling-law claim is made by this seed.
