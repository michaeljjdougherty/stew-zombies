# Stew Zombies on Xbox

The Xbox version is the same web game, packaged as a UWP app that runs it in
Edge **WebView2**, the way Construct 3 exports HTML5 games to Xbox. Nothing in
the game's own code changes. The website and the Xbox app are built from the
same `src/` and `assets/`.

## Why this route

- **Xbox only offers WebView2 to UWP apps.** The GDK, Microsoft's main model
  for console games, has no web view, so a GDK version would mean rewriting
  the game in Unity, Unreal or Godot.
- **UWP + WebView2 keeps the whole game as it is:** three.js, the menus,
  careers, GobbleGum and online co-op.
- **Not confirmed yet:** whether ID@Xbox's new self-publishing path (Dec 2,
  2026) takes UWP games. Its announcement names only GDK engines. Ask ID@Xbox
  when joining, before going further than playtests.

## What's here

| Path | What it is |
| --- | --- |
| `StewZombies.sln`, `StewZombies/StewZombies.csproj` | The UWP app (C#, WinUI 2 WebView2, x64). |
| `StewZombies/App.xaml.cs` | Draws edge to edge on the TV, stops the controller turning into a mouse cursor, and keeps B from quitting the app. |
| `StewZombies/MainPage.xaml.cs` | Serves the game from the package at `https://stewzombies.example/` and turns off the "click for sound" block. It also turns off context menus, zoom, pop-ups and dev tools, and reloads if the browser process crashes. |
| `StewZombies/xbox-shim.js` | Runs before the game: sets `window.STEW_PLATFORM = 'xbox'`, hides the cursor and the mouse/sound hints, and adds the on-screen keyboard and the performance counter. |
| `StewZombies/Package.appxmanifest` | App identity, tiles and version. The identity is a placeholder until Partner Center assigns the real one. |
| `StewZombies/Assets/` | Tile and splash images (`tools/xbox/make-tiles.py`). |
| `../tools/xbox/stage-web.mjs` | Copies the game into `StewZombies/web/` (not checked in) and bundles three.js and PeerJS, so it loads with no CDN. |
| `../.github/workflows/xbox-package.yml` | Builds a signed test package on a Windows runner. No Windows PC is needed. |
| `../tests/xbox_headless.mjs` | Checks the project, stages the game and loads it in a browser with the internet cut off. It also tries the on-screen keyboard and the performance counter with a fake controller. With `XBOX_PEER_MODULE` pointing at the npm `peer` package, it checks that the packaged game can host an online game over WebRTC. |

Careers and settings are saved in the app's own storage under
`stewzombies.example`. **Never change that host name** once anyone has a
save. Careers, leaderboards and online co-op still need the internet; solo
play doesn't.

## Building

**From a Mac (or anywhere):** GitHub, then **Actions**, then **Xbox package**,
then **Run workflow**. After about 5 minutes, download
**StewZombies-xbox** from the run's Artifacts. It holds:

- the `.msix` package;
- a `Dependencies/x64` folder;
- `StewZombies_Test.cer`.

**On a Windows PC:** install Visual Studio 2022 with the *Universal Windows
Platform development* workload. Run `node tools/xbox/stage-web.mjs`, then
open `xbox/StewZombies.sln`. Set the target to *Release | x64 | Remote
Machine* and enter the Xbox's IP address to deploy and debug on the console.

Re-run `stage-web.mjs` (or the workflow) after every game update, then bump the
third number of `Version` in `Package.appxmanifest` before installing over an
older build.

## Installing on a dev-mode Xbox

1. Open Device Portal from any browser at `https://<xbox-ip>:11443`. Dev
   Home shows the address. Accept the certificate warning.
2. **Home**, then **Add**. Pick the `.msix`, then add every file from
   `Dependencies/x64` (WinUI, VCLibs, .NET Native).
3. Launch **Stew Zombies** from Dev Home's app list.

## On-screen keyboard

Press **A** on any text box to open a controller keyboard. That covers the
username, PIN, online name, room code and developer code. PIN boxes get a
number pad. While the keyboard is open, the game sees an idle controller, so
your presses don't also hit menu buttons.

| Button | Does |
| --- | --- |
| D-pad / left stick | Move |
| A | Type the key |
| X | Delete |
| Y | Space |
| LB | Caps |
| LT / RT | Move the cursor |
| B | Close, keeping what was typed |
| Menu | Done |

A USB keyboard plugged into the Xbox also works.

## Performance counter

Hold **View** and click **both sticks** (LS + RS) to show or hide a counter in
the top-left corner. It shows:

- fps, the 1% low and the slowest frame;
- JavaScript memory;
- the canvas size;
- the GPU.

It works on any screen, separately from Settings › Show FPS. Note the numbers
for each map and graphics preset.

## Things to check on the console

- [ ] Sound plays from the title screen without pressing anything.
- [ ] The controller works in every menu and in game, and B never quits the app.
- [ ] The HUD isn't cut off at the TV's edges.
- [ ] Frame rate and memory on each map, using the performance counter. The Crust is the heaviest. Try the graphics presets.
- [ ] Career sign-in, leaderboards, and online co-op with a PC player.
- [ ] Menu text that only mentions keyboard or mouse.

## Before anything public

- **Licensed content.** The SpongeBob characters, the Bikini Bottom and
  Krusty Krab models, and copyrighted songs (the L4D "Tank" theme) are fine for
  a fan web game. They aren't fine on a store or in a 10,000-player playtest.
  They'd need to be stripped from the Xbox build, or replaced.
- **Xbox services.** Xbox sign-in, Xbox achievements and Xbox-network
  multiplayer rules (certification requirements for a retail release) aren't
  wired in. Private playtests skip certification.
- **Firebase.** If the web API key ever gets an HTTP-referrer restriction, add
  `https://stewzombies.example` to it, or careers stop working on Xbox.
