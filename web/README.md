# OpenNext Starter

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

Read the documentation at https://opennext.js.org/cloudflare.

## Develop

Run the Next.js development server:

```bash
npm run dev
# or similar package manager command
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Preview

Preview the application locally on the Cloudflare runtime:

```bash
npm run preview
# or similar package manager command
```

## Deploy

Deploy the application to Cloudflare:

```bash
npm run deploy
# or similar package manager command
```

## Downloads

The Downloads page links to a dated bulk snapshot of the data, hosted in a
Cloudflare R2 bucket (one per environment) and served from
`DOWNLOADS_BASE_URL`. The site itself stays static: the page is rendered at
build time from the manifest the export writes.

### Bucket layout

```
snapshots.json                       index of every snapshot, newest first (max-age=300)
snapshots/<id>/manifest.json         one snapshot: files, sizes, sha256, row counts, changes
snapshots/<id>/<table>.csv.gz        company_info, subsidiaries, shareholders, debt_instruments
snapshots/<id>/<table>.parquet
snapshots/<id>/ftm2j-snapshot-<id>.zip all CSVs plus dictionary.md
snapshots/<id>/dictionary.md
```

`<id>` is `YYYY-MM-DD-<hash8>`, where the hash covers the table contents, the
column descriptions, the license and source terms, and the schema version. Files under `snapshots/<id>/` are written
once and served as `immutable`; a prefix is never overwritten. Every file but
`manifest.json` is uploaded with `Content-Disposition: attachment`, so clicking
a link saves it rather than opening it in the browser.

### How CI publishes

[`deploy.yaml`](../.github/workflows/deploy.yaml) runs on pushes to `dev` and
`main`, and on manual dispatch.
[`weekly-rebuild.yaml`](../.github/workflows/weekly-rebuild.yaml) dispatches it
on `main` every Monday at 06:00 UTC, so prod gains a snapshot weekly when
upstream data changes.

Its `build-and-deploy` job, in order:

1. Reads `snapshots.json` through the authenticated S3 API (a 404 means no
   history yet; any other error fails the run), runs `pnpm run export`, then
   builds the site against the new manifest.
2. Uploads `snapshots/<id>/` (manifest.json last), checks that every file the
   page links answers on `DOWNLOADS_BASE_URL`, deploys the Worker, and only
   then writes `snapshots.json`. The index never names a snapshot the live
   site does not know.

If the data has not changed since the latest snapshot, the export reuses it
(the manifest carries `reused: <id>`), nothing is uploaded and the index is
left alone. The `publish_only` dispatch input uploads a snapshot without
deploying or touching the index.

Each GitHub environment needs `vars.DOWNLOADS_BASE_URL` (`https://<host>`, no
trailing slash), `vars.R2_DOWNLOADS_BUCKET`, and the bucket-scoped
`secrets.R2_ACCESS_KEY_ID` / `secrets.R2_SECRET_ACCESS_KEY`.

### Running the export locally

```bash
INPUT_DATA_DIR=../data/output DOWNLOADS_BASE_URL=https://downloads.example pnpm run export
```

This writes `.downloads/` (gitignored). A following `pnpm run build` with the
same `DOWNLOADS_BASE_URL` renders the Downloads page from it. To work on the
page without a real export, set `DOWNLOADS_FIXTURE=1` to use the checked-in
fixture manifest. Set `PREVIOUS_SNAPSHOTS_JSON` to a copy of the published
index to test reuse and the change summary.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!
