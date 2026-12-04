<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep the imported NAF occupation catalog in a browser-safe data module merged into the shared prospect sectors; stable short IDs let long occupation names pass search validation and resolve to their full search phrase.
- Derive occupation lists from persisted prospect sectors, sharing the exact sector filter across acquisition and CRM; imports inherit the selected search occupation so lists survive reloads without duplicate records.
- Keep metropolitan department data browser-safe; department searches filter returned postal codes rather than applying the city radius, preserving existing city searches and scheduled searches.
- Export the selected persisted occupation list as UTF-8 CSV with configurable delimiters and formula-safe cells; retain opt-out flags and do not claim vendor-specific compatibility without its import specification.
- Share normalized city filtering across list exports, acquisition and CRM; sort CSV records by the chosen occupation/city grouping without altering stored prospect records.
- Activity-sector lists reuse the occupation filter value with a `famille:<NAF section>` prefix, derived from the stored sector, so CRM, exports and acquisition share one filter without a new column.
- Website scans return emails and French phone numbers together; a found phone only fills an empty prospect phone, never overwriting Google Maps data.
