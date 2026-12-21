# Web app demo

Part of the [ContractLens README](../README.md).

## Live Demo

The web app is the hosted demo and a place to inspect saved check history.

[Open the deployed ContractLens demo](https://contractlens-iota.vercel.app/)

The hosted demo accepts only the built-in `/api/demo/products/v1` and
`/api/demo/products/v2` routes. Local and self-hosted installations can also
check validated public HTTPS endpoints. The hosted demo shows deterministic
results; live AI explanation requests are available only in local development.

The **Next check** preview under the version buttons shows the saved baseline
and selected target before you run a check. Switching versions updates this
preview without changing the recorded result below. The **Baseline** label marks
the saved demo version independently. It moves only when the baseline changes.
When both sources are demo versions, **Change baseline** offers the other
fixture. Confirm inline or cancel. Switching preserves the target and history
without running a check. For real APIs, review a recorded response before accepting it.
The header wave sweeps once per check. With reduced motion enabled the wave
stays still and field navigation is instant.

To try the breaking-change workflow:

1. Check the guidance under **Run check**. The shared demo may already show another visitor's result. Look under **Saved baseline response** for the current baseline version.
2. Choose the matching version and select **Run check**. Expect a `Pass` with `0 changes found`.
3. Choose the other version. This saves the target but does not run a check. The guidance identifies which version the previous result belongs to.
4. Select **Run check**. Expect a `Fail` with `3 changes found`. From v1 to v2 the changes are:

   - `price` changed from number to string
   - `title` is missing
   - `name` was added

   With a v2 baseline, the same changes appear in reverse.

5. If you intend to change the shared baseline, select **Accept as new baseline**. Reload the page. The result still shows the previous check's `Fail`, but the response is now the saved baseline and the app no longer offers to accept it again.
6. Select **Run check** to verify the new baseline. The result should be `Pass` with `0` changes. The earlier failure stays in history.

The comparison workspace places detected changes directly above the saved
baseline and latest recorded response. Recent checks appear beside the result
on wide screens and below it on smaller screens. Use the **Response / Schema**
switch to inspect either view. Select a field name in **Detected changes** to
focus its matches in both panels. Switch views without losing the selection.
**Clear focus** or Escape in the evidence section returns to the field.
After acceptance the panels match, so highlighting and selection are disabled
for that historical comparison.

Minus (baseline) and plus (latest) mark before/after values, not severity.
For a nested path like `items[].price`, the panels locate the first match and
highlight all visible occurrences. List schemas describe the whole list;
the checker does not pair individual items. Ambiguous keys containing path
syntax may have no highlight. The table remains the source of schema impact.

On smaller screens, changes and response panels stack vertically. Long JSON
scrolls within each panel; previews are limited to 200 lines and 2,000 characters
per line. Selecting a field shifts the preview if needed. The copy button
copies the full JSON for the selected view.

Response and schema panels show the baseline source URL and the latest checked
URL separately. Selecting v1 or v2 changes the next check target, not the saved
baseline. Capturing or accepting a baseline records its source; older baselines
show "Source not recorded" rather than guessing from the configured endpoint.

The **Baseline → Checked** row and Recent checks show the two source URLs
recorded **at the time of each comparison**. Accepting v2 after a v1 → v2
failure leaves that result as v1 → v2. The baseline JSON panel now shows the
**current** saved v2 response. A rerun against v2 shows v2 → v2.

The row records URLs, not a copy of the old baseline body. A single URL can
return different responses over time. Missing sources on older checks show
“Not recorded”. First captures and errors show only the endpoint involved
because no comparison took place.
