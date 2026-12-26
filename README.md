# BuildSphere Client portal

React portal (Vite, TypeScript). This folder works by itself. Start the API first.

```
npm install
npm run dev        # http://localhost:5174
npm run build      # type-check and production build in dist
```

The portal sends `/api` to `http://localhost:4000`. Set `API_URL` to use another address while developing.

| Folder | What it holds |
|---|---|
| `src` | This portal. `src/app.ts` maps every screen to what it shows. |
| `packages/data` | API client, session, access rules and record definitions |
| `packages/ui` | Design system, tables, forms, files, sign-in and menus |

`packages` is the same in all five portals. If you change it in one, copy it to the other four.

## Vercel

1. Deploy the API and note its address.
2. In `vercel.json`, replace `YOUR-API-ADDRESS` with it, without `https://`.
3. Import this folder as a Vercel project. The build settings are already in `vercel.json`.
4. Add this portal's address to `ALLOWED_ORIGINS` in the API project, and redeploy the API.
