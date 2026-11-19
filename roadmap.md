# Alinma Smart AI
- [x] Arabic dashboard, reference design, customer navigation and synthetic demo data
- [x] Shared 22-product catalog, detailed income assessment and comparisons
- [x] Confirmed transfers, bills, cards, savings and payment protection
- [x] Financing submission and employee review with audit history within the demo session
- [x] Single-conversation Gateway assistant with server-stored demo account history
- [x] Cloud persistence and profile/role schema; demo session access controls
- [x] Desktop/mobile browser checks and financial-rule tests

## Remaining limitations
- Production account login and cross-device access are not implemented; demo identity is bound to this browser's private cookie.
- Production employee authorization and separate employee accounts require the owner's employee identities and access policy.
- Speech recognition depends on browser support and microphone permission; audible input has not been verified.
- Switching demo customer profiles did not update the visible account during browser verification; the payment-protection end-to-end check remains unverified, though its calculation tests pass.
- Existing-contract deferral and contract transfer have intake fields but no dedicated contract simulation engine.
- No real bank API, official pricing, disbursement or regulatory validation; reports are deterministic, not AI credit memos.