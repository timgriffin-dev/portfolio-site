---
title: "Battleship Lite: an old console game as my first harness project"
description: "I picked up a C# game from 2023, wrote a spec with runnable evals, and let an AI agent move it to .NET 10. Here's what that taught me."
date: 2026-12-04
updated: 2026-12-08
stage: sprout
plant: battleship-lite
tags: [harness, evals, csharp]
repo: timgriffin-dev/BattleshipLiteApp
---

Battleship Lite is a two-player Battleship game for the console, written in C# in 2023 and inspired by Tim Corey. Each player places five ships on a 5×5 grid, then you take turns firing at squares like `B3` until one fleet is gone.

It sat untouched for three years. That made it a good first project for my personal AI harness, the setup I'm building for working with AI coding agents: small, real, and a little out of date.

## The spec came first

Before any code changed, I wrote a spec. It sets the goal (unit tests for the game logic, then move from .NET 6, which is out of support, to .NET 10), what's out of scope, and how we'd know it was done. "Done" meant four evals, each one a script you can run:

- the game logic unit tests pass
- every project targets .NET 10
- a scripted game plays through to the victory screen
- the secret-scanning commit hook is in place

The rule that made this work: **every eval has to fail before the work starts.** An eval that already passes isn't testing the change. Once all four passed, the work was done, and I didn't have to take the agent's word for it.

## The fun part

While I was in there, the game got a proper ending. The winner now sees a KABOOM banner over ASCII art of a ship's captain, and anyone who types `uncle` to quit gets told they waved the white flag.

## What I learned

### Software development

- Write tests for old code before you upgrade it. The game logic got unit tests first, so the move from .NET 6 to .NET 10 had something to break against.
- A scripted game that plays through to the victory screen catches what unit tests can't: the whole console flow, from placing ships to the final banner.

### AI engineering

- Every eval has to fail before the work starts. An eval that already passes isn't testing the change, and once all four passed I didn't have to take the agent's word for it.
- Start a new way of working on something small and real. A three-year-old game was big enough to matter and small enough to check every change myself.
