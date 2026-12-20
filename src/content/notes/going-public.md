---
title: "Going public"
description: "Why this site's code is going public, and what that took: a README, a license, some cleaning up, and keeping one project private."
date: 2026-12-06
updated: 2026-12-08
stage: seed
plant: this-site
tags: [open-source]
---

I'm making the code behind this site public. I want people to be able to see how I work, not just read about it: every change here starts as a short spec, the checks that say it's done are written and shown failing before any code changes, an AI coding agent builds it, and a separate review checks the result against the spec before I merge.

That's much easier to show than to describe, so the repo itself should be readable.

## What it took

- **A README.** One page that says what the site is, shows the island, explains how the page loads, how to run it and its checks, and how I work. The checks are all listed with their specs, and each one is a plain command anyone can run by hand.
- **A license.** The code is MIT, so anyone can reuse it. The notes are mine: all rights reserved.
- **Cleaning up.** Anything that pointed at private places had to go. The Battleship Lite note linked to a repo that is private now, so that link became a plain sentence about what the setup is.
- **Keeping one project private.** The covered seedling on the island is a game I'm making. It stays under its glass, with no page and no link, until it launches.

## What's left

A little more tidying before the switch is flipped. This note will grow as that lands.

## What I learned

### Software development

- Make every check a plain command anyone can run by hand. A README that lists them with their specs shows how the work is judged, not just what it does.
- Cleaning up for the public meant moving private things into files git ignores, not deleting them, so nothing about how I work was lost.

### AI engineering

- An agent's workspace isn't a public repo. A cold read found a private to-do list, agent instructions and my name and dates in code comments, and the agent had left them all.
- Privacy needs a check, not a promise. A check now scans every tracked file for private names, so a slip fails before it ships.
