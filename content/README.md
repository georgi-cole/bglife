# Remote story library

Edit reviewed bilingual JSON arrays in `catalog/`, manage availability/version in `control.json`, and read [`docs/CONTENT_AUTHORING.md`](../docs/CONTENT_AUTHORING.md) for the schema, limits, workflow and real content counts.

This directory is source material for independently published JSON content. It must not be copied into an app's bundled assets, browser JavaScript or offline playtest HTML. Imported files in `proposals/` are excluded from publication until reviewed and moved into `catalog/`.

Commands:

```sh
npm run content:validate
npm run content:build
npm run content:simulate
```
