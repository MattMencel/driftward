# Driftward: Interface

How the game looks and how a player gives orders. The rules live in [design.md](design.md).

The board is the interface. Fleets sit on the map as cardboard counters, a player selects a stack
or a star and acts on it from a radial wheel, and a tray along the bottom spreads out whatever is
selected. A slim HUD across the top replaces the side panel.

## Art

The look is a navigator's chart: dark ink, fine linework and a faint plotted grid, with glow kept
for the stars. Everything is procedural or flat vector. There's no hand-painted art in v1.

**Colour.**

- Player colours are orange `#D6812E`, periwinkle `#908AEA`, pink `#F7B9F0` and lime `#9BEA6A`.
  Every pair stays at least ΔE 15 apart (OKLab × 100) under simulated protanopia, deuteranopia and
  tritanopia, and every colour is at least ΔE 10 from the star colours in normal vision. A test
  holds the palette to those limits.
- Colour never carries ownership alone: each player also has a fleet marker shape (chevron,
  diamond, square, circle).
- Cyan `#4FC3F7` is the interface accent. It isn't a player colour.
- Stars keep their spectral colours: B `#8FB4FF`, A `#F2F5FF`, G `#FFE27A`, K `#FFAD5C`,
  M `#FF6B5C`.

**Type.** IBM Plex, self-hosted: Plex Sans Condensed for labels and text, Plex Mono for numbers.

**Chits.** Ships, installations and Industry appear as chits, after the cardboard counters of 1970s
wargames: a rounded square in the owner's colour, inked technical line art, the count in the corner
and the unit name in ink on a cream band, with a hard offset shadow. Chit ink keeps at least 4.5:1
contrast on every player colour, and a test holds it there. The line art is original to Driftward,
single-colour SVG.

**Controls.** Every screen shares one set of cardboard controls. Buttons are die-cut card with the
chits' offset shadow and press flat to cream when chosen. Small choices are segmented button rows.
Counts are −/+ steppers on a cream strip that also take typed numbers.

## The board

- A static starfield in three depth layers, drawn once per game from the seed.
- Nebulae are soft procedural clouds from the seed, over the nebula hexes, with a faint outline
  around each nebula region so the movement cost stays readable.
- The hex grid is always visible but faint, and brightens along a planned route.
- Star size scales with spectral class, B largest and M smallest, with a soft glow.
- Each explored star shows one pip per planet: colour for habitability, size for population cap,
  and a ring for a rich planet.
- Three states of knowledge: an unexplored star is a hollow outline, current information is solid,
  and stale information (an old colony or presence sighting, or a remembered fleet) is dashed and
  faded, with the turn it was seen.
- Supply range is a dotted contour in the player's colour.
- A colony's defences are marks on its ring: a tick per Defense Battery, a longer tick per Heavy
  Battery, a heavier outer ring for a Fortress and a dome arc for a Planetary Shield, shown only
  when the viewer knows them.
- Motion is ambient only: nebulae drift, stars twinkle and the selected fleet pulses. Nothing
  animates a game state change. All motion stops under `prefers-reduced-motion`.

**Pan and zoom.** The board opens fitted to the screen. The mouse wheel zooms around the pointer,
dragging the board pans, and the map can't be dragged past its edges. Zoom runs from the fitted
view in to 4× world scale, where a hex is about 140 pixels across and labels, drawn at 4×, are
still sharp. A fit button and the F key restore the opening view; the button moves into the HUD
when the HUD arrives.

## Views

The board has two views. The view decides what a click hits, so a star and a counter a few pixels
apart never compete for the same click. Zoom only changes how things are drawn.

|                   | System view                               | Counter view                     |
| ----------------- | ----------------------------------------- | -------------------------------- |
| Clicks hit        | Stars                                     | Counters                         |
| Fleets drawn as   | Small shape markers with a ship count     | Stacks of chits                  |
| Right-click opens | The system wheel                          | The fleet wheel                  |
| The tray shows    | The selected colony                       | The fleets in the selected hex   |
| N goes to         | The next colony with Output left to spend | The next fleet that needs orders |

- The HUD toggle and the V key switch views.
- A Production turn opens in System view. Every other turn opens in Counter view.
- Holding T hides every counter and marker in either view, so the stars, pips and supply contour
  underneath can be read. Releasing T brings them back.
- In System view the fleet markers aren't clickable. In Counter view the stars aren't clickable.

## Counters

- Every fleet in a hex goes in one stack, drawn as its top chit over a depth edge with the number
  of fleets. Zoomed out past the point where a chit is readable, a stack draws as the player's
  shape with a count instead.
- Clicking a stack of several fleets brings the next one to the top. The wheel, a drag and the
  tray's selection act on the top fleet.
- A fleet that needs orders gets a dashed amber ring. A sleeping fleet's counter is dimmed.
- Dragging one of your counters onto a star gives it a move order to that star. The route and the
  supply contour draw live during the drag, and a drop on a star the fleet can't reach is refused
  with the reason.

**Enemy stacks** follow the fog of war rules in [design.md](design.md#fog-of-war):

- An enemy fleet seen only as a size band is a face-down counter in the owner's colour and shape,
  marked S, M or L.
- An enemy fleet whose ships are known shows its chits face up, read-only.
- An enemy fleet out of sight is a dashed, faded counter marked with the turn it was last seen
  (T12). It keeps whatever was last known, until the player's scanners see that hex again.

The wheel doesn't open on an enemy stack. Hovering it shows what the player knows.

## Hover

Hovering a hex shows one passive peek card next to the pointer, kept inside the board. It lists the
star (class, each planet's habitability, cap and Rich), any colony (population, Output and known
defences), and each stack (composition or size band, status, and the destination for the player's
own fleets).

## Action wheels

Right-click opens a radial wheel centred on what was clicked, after Open ASL's action wheel. An item
either acts and closes the wheel, or opens a nested ring in place. The hub names the current ring
and steps back up a level. Escape steps back up a ring and closes the wheel from the top. A click
elsewhere closes it.

An item the player can't use right now stays on the ring, greyed out, and its hint says why
("needs Pressure Domes", "no Transports aboard", "over budget").

**Fleet wheel** (Counter view, on one of your fleets that can take orders):

- Move: pick a destination star on the map. Waypoints are added with Shift-click.
- Split: turns the tray into drop zones for a new fleet.
- Merge ›: a ring of the other fleets of yours in the hex.
- Hold: stop on this star instead of carrying on along the route.
- Sleep, or Wake on a sleeping fleet.
- Unload ›: a ring of the explored planets here and at the end of this turn's move. Picking one
  lands every free colonist there, and picking it again cancels. Industry Transports get their own
  entries for your colonies. The fleet tray adjusts the count.
- Attack ›: a ring of the enemy colonies at the end of the move, for a fleet with warships.
- Stance ›: Target warships or unarmed, and Never retreat, Retreat if losing or Retreat at once.

**System wheel** (System view, on a star with a colony of yours):

- Ships ›: a ring of every ship the colony can build, with its price. Each pick adds one to the
  build order.
- Defenses ›: the same for batteries, Fortresses and the Planetary Shield.
- Industry +1.
- Research ›: the colony's share of Output for research.
- Details: the full colony and system breakdown in the tray.

On a star without a colony of yours the system wheel offers only Details.

## Tray

A strip along the bottom of the board shows the selection in full.

**Fleet tray** (Counter view): each fleet in the selected hex as a row of chits with its status
and destination, and Transports with the population aboard.

- Split turns the tray into drop zones. Dragging chits into the new slot builds the new fleet,
  named after its parent (f1+1) until the turn resolves and it gets a real id. Both fleets take
  their own orders that turn. Undo split folds it back and drops its orders.
- Dropping one fleet's chits onto another fleet merges them.
- Under the fleets, the selected fleet's unload steppers set how many colonists or Industry
  Transports land on each planet here and at the end of the move.

**System tray** (System view): the selected star's system card, a row per planet with what the
player knows of its colonies. For a colony of yours it adds the installations as chits, the build
tray of chits (click to add one, − to take one off), a budget bar that turns red when the spend
passes Output, and the research share with the technologies it is paying toward.

## HUD

A slim bar across the top of the screen holds:

- The player's mark and name, and the turn track with the next Production turn.
- The view toggle.
- The N hint: "2 need orders · Next" in Counter view, "3 colonies with Output left · Next" in
  System view. It hides when there's nothing to go to.
- Research, Planets and Log buttons, each opening a drawer over the right side of the board.
- The fit button.
- Quit, and End turn with the order count and an error badge. Clicking the count opens this turn's order
  list. End turn has no keyboard shortcut, because nothing can be undone once every player has
  submitted.

**Research drawer.** Research is planned once per player, not per colony. The drawer pins an
ordered plan above a tree of the three tracks, coloured per track, with each level's unlock rule
written between levels, cross-track requirements tagged, and discounts shown. Clicking an open
technology adds it to the plan. Each colony only sets how much Output goes to research. The client
fills the plan from the top and writes each colony's share into its build order, never paying past
a technology's cost. Progress bars show what is paid in solid colour and this turn's payments
striped. The plan is kept with the hotseat session and drops technologies once researched.

**Planets drawer.** Every known planet and every sensed but unexplored star, filtered by All, Open
or Prime. Picking one switches to System view on that star.

**Log drawer.** This player's events from the last resolution, in the order they happened.

## Keys

| Key            | Action                                                        |
| -------------- | ------------------------------------------------------------- |
| V              | Switch view                                                   |
| T (hold)       | Hide counters                                                 |
| N              | Next fleet that needs orders, or next colony with Output left |
| F              | Fit the map to the screen                                     |
| Esc            | Step back a ring, or close the wheel                          |
| Arrows or WASD | Pan                                                           |

N in Counter view switches nothing: it pans to the fleet, selects it and shows it in the tray. N in
System view does the same for the colony.

## Touch

Tap selects, long-press opens the wheel, dragging a counter moves it and pinching zooms. A Peek
button in the board's top-right corner stands in for holding T: counters hide while it is held.

## Code

Each wheel's items, with their enabled state and hint, come from pure functions of the player's
view and this turn's orders, tested in Vitest. The React wheel only draws them. The same functions
can later feed a computer opponent or the server.

## Delivery

Five pull requests, each leaving the game playable. The side panel stays until the last one.

1. Pan and zoom, and this document.
2. Counters, the two views, the hover peek, enemy stacks and holding T.
3. The fleet wheel and fleet tray, dragging to move, split and merge, and N for fleets.
4. The system wheel and colony tray, N for colonies, and the Research and Log drawers.
5. The HUD replaces the side panel, the full key map, and touch.
