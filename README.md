# dullegil (둘레길)

Offline-first Korean walking & cycling trail explorer and BYOS GPX track recorder (PWA).

- **Live App**: https://dullegil.iseohyun.com
- **Trail Data Repository**: [iseohyun/trail](https://github.com/iseohyun/trail) (`https://iseohyun.github.io/trail/`)
- **Geo Data Repository**: [iseohyun/geo](https://github.com/iseohyun/geo) (`https://iseohyun.github.io/geo/`)

## Features

- **Offline-First Korea Trail Map**: Prefetches administrative boundaries (`geo-v1`), road tiles (`geo-v1`), and official Korea Dullegil GPX tracks (`trail-v1`) on Wi-Fi so maps, routes, and elevation profiles work without mobile data.
- **Official Trails**: Korea Dullegil walking & cycling routes (해파랑길 · 남파랑길 · 서해랑길 · DMZ 평화의 길) with region density, difficulty/region/keyword filters, route playback, and elevation profiles.
- **BYOS Custom Tracks (`sh-byos/1.0`, `kind: "trail"`)**: Create tracks on the map, fork official courses, import/export `.gpx` and `.trail.json`, record foreground GPS routes, and share via cloud links or snapshots (`#s/gd/`, `#s/url/`, `#s/z/`).
- **WebApp Common GUI & Plans Series Standard**: Responsive 3-column axis (`≤600` · `601–1279` · `≥1280`), 12 themes + custom theme/sea color, SVG region map ↔ Leaflet view sync, and 53-week walking history graph.

## Development & Build

```bash
npm ci
npm run dev       # http://localhost:5182 (auto-falls back to ../trail if available)
npm run build     # TypeScript check + Vite production build
npm run preview
```

## License

Source code follows the project repository terms. Map and trail datasets retain their original public-data licenses listed in **정보 › 사용된 오픈소스**.
