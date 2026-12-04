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
