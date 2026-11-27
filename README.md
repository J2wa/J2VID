# J2VID — Video annotation workspace

Create and review timed video scene descriptions from screenshots and optional audio. The workspace supports AI-assisted scene drafting and revisions, subtitle transcription, manual edits, and JSON/PDF import and export.

| Vercel project | URL |
| --- | --- |
| `j2viddd` | [video.acesintelligence.xyz](https://video.acesintelligence.xyz) |
| `j2vid` | [j2vid.vercel.app](https://j2vid.vercel.app) |

Both projects use this repository at its root with the Vite preset. Configure environment variables per project.

## Local development

```sh
npm ci
cp .env.example .env
npm run dev
```

The local Node server hosts the frontend and API. Configure shared user/admin passwords and a development Upstash Redis database using [Login and live activity](LOGIN_SETUP.md). See [Annotation standards and subtitle setup](ANNOTATION_SETUP.md) for the server-side key pools. Gemini and OpenRouter provide scene generation. Deepgram is the default subtitle provider, with Gemini available as an explicit selection. Review generated descriptions and timing against the source media before exporting.

## Checks

```sh
npm run lint
npm run build
node --import tsx --test tests/*.test.ts
```
