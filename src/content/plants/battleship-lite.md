---
title: "Battleship Lite"
description: "A two-player console Battleship game in C#, from 2023, brought up to .NET 10 with a spec and runnable evals."
stage: evergreen
date: 2026-12-04
updated: 2026-12-08
repos: [timgriffin-dev/BattleshipLiteApp]
---

Battleship Lite is a two-player Battleship game for the console that I wrote in C# in 2023. Each player hides five ships on a 5×5 grid, then you take turns calling squares like `B3` until one fleet is gone.

In 2026 it became the first project I ran through my personal AI harness. An AI agent added unit tests for the game logic and moved it from .NET 6, which is out of support, to .NET 10, and four runnable checks said when it was done, including a scripted game played through to the victory screen.

## Creativity

- A game should end with a show. The winner gets a KABOOM banner over ASCII art of a ship's captain, because sinking the last ship deserves a moment, not just a line of text.
- The loser deserves a joke too. Typing `uncle` to quit tells you that you waved the white flag, so giving up still gets a smile.
