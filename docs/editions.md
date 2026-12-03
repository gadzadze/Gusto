# Two editions, one codebase

202 ships as two deployments of the **same code** (same `main`). They differ only by environment variables.

| | Client edition (first clients) | Lab edition (ours) |
|---|---|---|
| Purpose | the core product | build and sharpen the AI assistant and e-waybills |
| AI assistant (buyer and supplier) | off: `VOICE_ORDER_ENABLED` unset | on: `VOICE_ORDER_ENABLED=1` + `GEMINI_API_KEY` |
| E-waybill sheet | off: `WAYBILL_ENABLED` unset | on: `WAYBILL_ENABLED=1` |
| RS.ge sending | off | on: also `RSGE_ENABLED=1` + `RSGE_ENCRYPTION_KEY` (+ relay) |
| Data | real clients | fictional only, its own Supabase project |
| Privacy text | no Google (Gemini) item | with it |

Rules:

- A new lab feature gets **its own switch, off by default**, checked on the server (pages `notFound()`, actions refuse) and hidden in the UI. Add it to this table.
- Never share a database between the editions: the lab one gets fictional data and the client one real data.
- Features move to the client edition by setting the variable there, after a legal read of what it sends where.
- What the switches hide: AI dock, panel, mic and typed commands (`voiceOrderEnabled()`, `server/voice/config.ts`); the loading-sheet and order-page waybill links and `/supplier/orders/<id>/waybill` (`waybillEnabled()`, `server/features.ts`); the RS.ge settings card.
- `tests/unit/editions.test.ts` guards the waybill switch and the edition-specific privacy text.
