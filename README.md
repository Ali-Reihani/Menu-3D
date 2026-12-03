# MENUVERSE

MENUVERSE is a premium interactive 3D restaurant experience built with Vue 3, TypeScript, Three.js and Vite.

## Features

- Persistent Three.js dining environment
- Cinematic category navigation
- 3D and procedural food presentations
- Spatial product customization
- Glass shopping cart and order confirmation
- English, Turkish, Persian and Arabic interfaces
- TRY, EUR, USD, GBP and IRR display currencies
- Desktop and mobile layouts

## Project Structure

- `src/views/` — application-level customer and admin views
- `src/components/` — reusable Vue interface components
- `src/scenes/UniverseEngine.ts` — Three.js world and interaction engine
- `src/stores/` — Pinia application state
- `src/data/` — restaurant, category and menu data
- `src/types/` — shared TypeScript interfaces
- `public/models/` — GLB/GLTF assets

## Development

```sh
npm install
npm run dev
```

## Validation

```sh
npx vue-tsc --build
npm run build-only
```
