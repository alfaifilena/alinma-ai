<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

<!-- AGENT-MEMORY:BEGIN -->

- Keep deterministic financial calculations and the shared product catalog in browser-safe banking modules; model text must never supply authoritative arithmetic.
- Route customer, comparison, assistant and employee calculations through assessProduct and the reference-derived assess engine; use an explicit requested installment, never infer missing inputs or unsupported product pricing.
- Represent unrestricted internal transfers as source/destination-scoped pending operations distinct from safe-savings recommendations so both account directions use the same confirmed atomic ledger.
- Store synthetic demo state behind a private HTTP-only session cookie and service-scoped storage with revision checks; no browser identity or role is authoritative for actions.
- Use Secure, SameSite=None, Partitioned HTTP-only demo cookies for embedded previews; mutations require an existing cookie and must never silently create a replacement session.
- Pending operations have server-generated deadlines; only explicit ID-scoped cancellation deletes them, while modal dismissal preserves them for navigation and renewal.
- Keep demo startup independent of browser Auth: its functions use the HTTP-only demo cookie, so do not register the generated global bearer attacher until real account-authenticated functions exist.
- Keep each demo customer's ledger in the same revision-checked session document so debit and recipient credit persist atomically; use browser-safe virtual operation functions for rule tests.
- Compare three repayment durations of the selected product using the reference amortization helper and documented reference limits; persist chosen months and its calculated requested installment through the existing profile selection action so employee reports reproduce the scenario.
- Demo role selection authorizes only synthetic hackathon actions and is never production bank employee authentication.
- Use Gateway Responses streaming with session/customer/conversation-bound server-signed assistant history, read-only tools and separate visual confirmations; reject unsigned or altered replies and never persist conversation text in the banking document.
- Keep conversation and intake memory-only in a provider keyed by assistant visibility, server chat cookie and customer; leaving the assistant destroys its state, invalidates late responses and hides prior chat confirmations without modifying durable banking records.
- Calculate validated financing drafts locally with the shared deterministic assessment before navigating; only scenario persistence and application submission require the customer role.
- Bound the assistant to the visual viewport and scroll its conversation container; explicit sends resume following after manual upward scrolling.
- Keep quick services in flow with bounded internal scrolling above measured navigation; dismiss outside and animate only the launcher once to avoid overlap.
- Dispatch assistant quick actions through existing chat reads and deterministic financing intake; pause rather than erase intake when switching services, preserving confirmation-only money movement.
- Render banking pages through the root provider and shared shell; route layouts must render Outlet so financing detail pages remain reachable.
- Keep financing intake drafts customer-scoped in a shared browser provider, separate from the confirmed server profile; edit invalidates results and selection, and only validated intake opens the results route, preserving reference calculations and employee submission actions.
- Render secondary-page back arrows in the shared shell, using positive router history indexes or typed parent links; confirmation arrows only dismiss their view so navigation never mutates banking state.
- Apply the shared theme through the document dark class with browser preference storage read after hydration; semantic global tokens theme all banking pages without changing customer state.
- Keep global Arabic readability rules scoped to the banking shell and portal dialogs in the shared stylesheet; adapt fixed-height surfaces and controls to readable text rather than shrinking labels.
- Keep the savings overview and savings-only ledger on the dedicated savings page, reusing existing recommendation and confirmed internal-transfer actions so presentation changes never reset balances or fork banking logic.
- Keep conversation messages separate from transaction records; persist app/chat origin on pending actions and ledgers, default legacy actions to app, and append confirmation/results only from the stored chat origin so shared confirmation UI cannot change provenance.

<!-- AGENT-MEMORY:END -->
- Run the conversational financing pre-assessment as a deterministic client flow using reference formulas (never the model), prefilling only answered wizard fields and leaving unknowns blank.
- Keep category intake unpriced until explicit catalog selection after assessment; preserve gross/net salary basis and keep the detailed draft outside the chat lifecycle so chat exit cannot discard it.
- Validate debit amounts and pending destinations again against the latest session before revision-checked persistence; on a conflict read the winner without replaying money movement, so concurrent requests cannot overspend.
- Derive savings reserves from recorded expenses, debts, bills and buffer with an explicit conservative limitation; missing inputs must not produce an invented spending forecast.
- Share a lazily initialized service-client module import across concurrent demo requests; cache no customer data, roles or authorization results.
- Gate every money transfer in the cookie-authorized action handler with an operation-scoped, expiring, attempt-limited demo OTP; show synthetic codes explicitly on screen, never treat them as production authentication, and keep execution in the existing revision-checked ledger.
- Keep contextual chat drafts memory-only; validate demo beneficiary additions server-side in the customer-scoped document, share them across reads and ledger checks, and require the shared confirmation for money movement.
