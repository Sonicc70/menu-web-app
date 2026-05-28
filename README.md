# Schemafy

A Next.js 16 app for extracting structured restaurant menu data from uploaded menu images or PDF scans.

The app processes files in the browser, sends compressed image data through a server-side API route, and returns editable JSON/CSV-ready menu data.

## Features

- Upload multiple JPG, PNG, WEBP, or PDF menu files
- Client-side PDF rendering and image compression with `pdfjs-dist`
- Server-side OpenRouter proxy so the API key never reaches the browser
- JSON and JSON V2 extraction formats
- Editable extracted menu items, categories, descriptions, and prices
- Drag-and-drop item reordering
- Combined multi-file menu view
- Copy JSON, copy individual categories, download JSON, and export CSV
- Swipeable file tabs with `swiper`

## Project Structure

All migrated app code lives inside the Next.js `app` folder.

```text
app/
  App.tsx
  page.tsx
  layout.tsx
  globals.css
  types.ts
  api/
    extract/route.ts
    openRouter.ts
  components/
    EditableField.tsx
    FileUpload.tsx
    MenuDisplay.tsx
    SwipeableTabs.tsx
  utils/
    fileProcessor.ts
    menuExport.ts
```

## Environment Variables

Create a `.env.local` file in this directory:

```bash
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL_ID=anthropic/claude-haiku-4-5
```

`OPENROUTER_MODEL_ID` is optional. If omitted, the app uses `anthropic/claude-haiku-4-5`.

## Development

Install dependencies:

```bash
pnpm install
```

Start the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Validation

Run lint:

```bash
pnpm lint
```

Create a production build:

```bash
pnpm build
```

Start the production server after building:

```bash
pnpm start
```

## API Route

The extraction endpoint is implemented at:

```text
app/api/extract/route.ts
```

The browser calls `/api/extract` with:

- `base64Image`
- `mimeType`
- `format`, either `v1` or `v2`

The route validates input, selects the correct server-side prompt, calls OpenRouter, strips markdown fences if needed, and returns the extracted JSON string.
