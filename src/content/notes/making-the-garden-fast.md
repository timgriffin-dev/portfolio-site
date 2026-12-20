---
title: "Making the garden fast"
description: "The handful of things that keep a 3D island from slowing down a site you came to read."
date: 2026-12-06
updated: 2026-12-08
stage: seed
plant: this-site
tags: [performance, threejs]
---

The island on the homepage is the fun part of this site, and also the heavy part: it needs Three.js and a graphics card to draw it. A note page needs neither. So the rule is simple: the garden must never get in the way of reading. These strategies keep it that way.

## The strategies

1. **A still picture first.** The page's HTML holds a picture of the island, so everyone sees the garden at once, before any JavaScript runs. The live 3D fades in over it later, from the same angle.
2. **Plain HTML everywhere else.** Note pages, plant pages and the notes index ship no JavaScript at all. The list under the island is plain HTML too, so phones, search engines and screen readers never need the 3D.
3. **Check for a real GPU before downloading anything heavy.** A tiny script asks for WebGL 2 first. With no WebGL, or only software rendering, the picture simply stays, and the 3D code is never fetched.
4. **Load the 3D code only when it's needed, but start early.** Three.js lives in its own file, pulled in with a dynamic import, so it never weighs on the first view. Where it will be used, the download starts straight away.
5. **Build when the browser is free.** The island is built only once the page is idle and the garden is on screen.
6. **Compile only what the first frame needs.** Shaders for things you can't see yet (the other sky's moon and stars, the birds) are compiled after the island shows.
7. **Everything is made from code.** No 3D model files to download, and each plant is one merged shape the graphics card draws in one go.
8. **Draw only when something moves.** The animation loop stops when nothing is moving, when the garden scrolls off screen, or when the tab is hidden.
9. **Small, self-hosted fonts.** The one display typeface is served from this site, Latin characters only.

## How I check it

Every speed claim on this site is a check I can run, not a feeling. The one that matters most loads the homepage as a phone would, with the CPU slowed four times, and times when the live island first shows and when it has faded in. It takes the middle of several runs and refuses to judge when the machine is busy. Other checks fail if the early download, the first-frame shaders or the short fade is undone.

## What I learned

### Software development

- Start with a still picture, then improve it. With a poster in the HTML the garden is never blank, so every speed trick after that is an upgrade, never a requirement.
- When a speed check starts failing, measure before fixing. Six builds timed in turns showed the site hadn't got slower; the laptop had. So the check now refuses to judge on a busy machine.
- A headless browser isn't a phone. When the garden stayed still on one iPhone, I couldn't test that phone again, so every possible cause was simulated in WebKit and handled, and a timing panel now names the cause on the spot.

### AI engineering

- Agents need numbers, not adjectives. "Fast" became a timed check with a limit, so an agent can tell for itself whether a change made the island slower.
- A flaky check blocks every agent's work at once. Fixing the timing check was worth more than any single speed fix.
