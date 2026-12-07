# Habitat — demo build

**Live demo:** https://anish-mehta76.github.io/habitat-demo/  
**Source:** https://github.com/anish-mehta76/habitat-demo

A static, no-build demo of Habitat Home (room planning) and Habitat Realty (seller prep), made for a 90-second pitch.

## Run it

```bash
python3 -m http.server 5173
```

Then open http://localhost:5173. Add `?reset` to the URL to restore the seeded demo state.

## Demo script

1. **Home → Inspiration:** "Load demo references" (or drop your own photos). The palette is extracted live; "Apply to room" recolors the plan.
2. **Home → Studio:** "Generate plan" with the seeded brief → review the diff → Apply. Drag the chair into the door walkway to see the ⚠ chip, then move it back.
3. **3D** toggle → orbit; **AR preview** shows the product and a QR code; **Record walkthrough** downloads a 10 s .webm.
4. **Realty → Property & comps:** filter to Sold, watch the median update; add a manual comp.
5. **Realty → Staging & prep:** before/after slider, toggle a renovation, see readiness change.
6. **Realty → Report:** Export PDF (Sources & limitations included). "Open in Habitat Home" turns the staged room into an editable plan.

## Data and honesty labels

- All property data (subject, value estimate, comps, market trend) is a **synthetic fixture**, labeled in the UI. A value estimate is not an appraisal.
- Product prices and dimensions are a demo catalog.
- The planner is rule-based and runs in the browser. No API keys are used.
- Map tiles © OpenStreetMap contributors. three.js, Leaflet, model-viewer, and qrcode-generator load from CDNs, so the first load needs internet.

## Known limitations

No live scanning, no live property API, social account import is behind a flag (off), AR on a phone needs the site deployed publicly.
