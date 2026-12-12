# REST contracts

Base URL is `EXPO_PUBLIC_API_URL`; all routes except `/health` and `/auth/*` require `Authorization: Bearer <accessToken>`. JSON input/output. Errors: `{"error":{"code":"validation","message":"Check the supplied fields."}}`. Validation is implemented by shared Zod schemas (`src/core/index.ts`) and endpoint schemas (`src/api/app.ts`). Unknown input fields are stripped. 400 validation, 401 expired/invalid auth, 404 missing/other-user analysis, 409 profile/idempotency conflict, 413 large request, 415 unsupported image, 429 rate limit, 502/503 provider error/unavailable.

| Method and route             | Input                                                     | Response / behavior                                                |
| ---------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------ |
| GET `/health`                | none                                                      | `{status:"ok"}` after database query                               |
| POST `/auth/signup`          | email, password (12–128 chars)                            | 201 user, profile, accessToken, refreshToken, expiresIn            |
| POST `/auth/signin`          | email, password                                           | same shape; invalid credentials 401                                |
| POST `/auth/refresh`         | refreshToken                                              | rotates both credentials; old token cannot replay                  |
| POST `/auth/signout`         | refreshToken                                              | 204; revokes current session                                       |
| GET `/me/profile`            | none                                                      | Profile                                                            |
| PUT `/me/profile`            | Profile with last server version                          | version+1; stale version 409                                       |
| GET `/products/search?q=...` | 2–100 character explicit query                            | `{products:Product[]}`, max 12                                     |
| POST `/ocr/extract`          | `{base64:"..."}` JPEG/PNG                                 | originalText, sections, confidence or null, uncertainSpans, source |
| POST `/analyses`             | UUID id, ISO createdAt, profile snapshot, IngredientInput | 201 recomputed Analysis; UUID idempotency                          |
| GET `/history`               | none                                                      | `{analyses:Analysis[]}`, newest 200                                |
| GET `/analyses/:id`          | UUID                                                      | owned Analysis                                                     |
| DELETE `/analyses/:id`       | UUID                                                      | 204, cascades conversation                                         |
| GET `/analyses/:id/chat`     | UUID                                                      | `{messages:[{role,text,source,created_at}]}`                       |
| POST `/analyses/:id/chat`    | question 1–1000 chars, consent:true                       | `{text,source}`; 20 questions per thread                           |
| DELETE `/analyses/:id/chat`  | UUID                                                      | 204                                                                |
| DELETE `/account`            | `{confirmation:"DELETE"}`                                 | 204; irreversible cascade                                          |

Profile: `{version:1,selections:[{name:"milk",kind:"allergy",custom:false}],restrictions:["vegan"]}`. Kinds: allergy, intolerance, preference. Restrictions: vegetarian, vegan, gluten_avoidance. Custom names are not treated as curated aliases.

IngredientInput: `title`, `originalText`, reviewed `text`, `contains`, `traces`, `nutritionText`, `source` (manual/ocr/openfoodfacts), `confirmed`, `complete`, `uncertain`, `conflict`, optional immutable `product`, and `nutrition` array. Nutrition values must have a name, finite nonnegative value, unit (g/mg/kcal/kJ), and basis (100g/100ml/serving). The API can validate shape, not prove the truth of user-submitted label data. The client omits conflicting product nutrition.

General JSON maximum 8 MB; decoded OCR payload maximum 5 MB with JPEG/PNG signature validation. The provider decodes the actual image; a signature alone is not claimed as full image validation. Authentication is limited to 30 requests/15 minutes/IP; general API 120/minute/IP; search 6/minute/IP; OCR 4/minute/IP; chat 6/minute/IP. OFF adapter additionally limits outbound requests to 8/minute/process, below documented search quota, with a 100-entry, 15-minute cache and 12-second deadline. Claude uses max_tokens=600 and a 20-second deadline. No cloud request is retried automatically; the user can retry.

Provider fixtures are opt-in through `PROVIDER_MODE=fixture` (OCR/chat) or the separate all-fixture development server. Fixture mode is refused in production and responses are visibly labeled.
