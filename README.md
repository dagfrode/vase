# Geometric Vase Generator

A browser tool for designing 3D-printable vases: a geometric outside, a stem-friendly inside and a heavy base so tall bouquets (long-stem roses) don't tip over.

**Live:** https://dagfrode.com/vase/

## Features
- 15 shapes and patterns (polygon, faceted gem, star, fluted, pleated, origami chevron, diamond, lattice, Voronoi, weave, ripples, honeycomb …), twist, and blending from one pattern into another
- Side profiles incl. bottle, teardrop and stepped tiers, plus lean and organic wobble
- Stability analysis: printed weight, centre of mass with water and bouquet, tipping angle
- Ballast pocket in the base (filled with steel shot or sand mid-print), hollow-sides mode
- Stem insert (separate STL), "fit vase to these stems", printer bed check, print notes
- Colour/finish preview, saved designs and shareable links
- Binary STL export

## Files
- `index.html`: UI and 3D preview ([three.js](https://threejs.org) r187 from a CDN)
- `vase.js`: geometry, mass/stability maths and STL writer, no dependencies (also runs in Node)
- `og.png`: link preview image (Open Graph, 1200×630) for Slack, social media and chat apps

No build step: open `index.html` in a browser.
