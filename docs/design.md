# Driftward: Game Design

Driftward is a 2–4 player space colonization game played in the browser. Players explore an unknown
region of space, carry their people to new worlds, build industry and fleets, and fight for the best
planets. The rules engine is the referee: it resolves every phase, rolls every die and offers only
legal orders.

_Driftward_ is a working title. All numbers in this document are starting values for playtesting,
not final balance.

## Goals

- A Standard game is an evening at the table or a few days online. The Short preset plays in 60–90
  minutes.
- Exploration matters: nobody knows what orbits a star until a ship goes there.
- Moving population is the central logistics problem.
- Secret, simultaneous orders, with information hidden by the server and not by player honesty.
- Every rule enforced by the engine, every roll shown in the log.

## Milestones

1. **Hotseat.** The complete rules loop (explore, colonize, grow, research, fight, win) on one
   device. No server.
2. **Online.** Server-refereed play on Firebase: lobby, seats, chat, play spread over days,
   spectating, replay.

## Players and setup

- 2–4 human players. No computer opponents in v1, but the engine exposes legal orders as data so
  an AI can be added later.
- Each player starts at their own map edge, at a position the generator balances for fairness.
- Starting forces: 2 Scouts, 2 Frigates, and Transports carrying 30 population.

## Game length

The game runs for a fixed number of turns. Every 4th turn ends with a Production phase, except the
final turn: a Production phase then would have nothing to spend on, so the game is scored instead.

| Preset             | Turns | Production phases | Rough hotseat time                  |
| ------------------ | ----- | ----------------- | ----------------------------------- |
| Short              | 24    | 5                 | 60–90 min                           |
| Standard (default) | 44    | 10                | an evening                          |
| Long               | 60    | 14                | a long evening, or online over days |

Setup also accepts a custom turn count, which must be a multiple of 4.

The rules are identical in every preset. Only the turn count changes. A Short game is an
expansion race that ends before late-game warships matter. The baseline timing (speed, supply
range, map size) is tuned for Standard: crossing the map takes about a third of the game.

## Map

- A procedurally generated hex map built from a game seed, so any game can be replayed exactly.
- Size depends on player count: 24×18 hexes for 2 players, 28×21 for 3, 32×24 for 4.
- 1 star per 14 hexes, giving 31, 42 and 55 systems. Stars are never adjacent to each other.
- Stars have procedurally generated names.
- Every star's spectral class (B, A, G, K or M) is visible from the start. A star's planets are
  hidden until it is explored.
- **Spectral mix.** Every map has a fixed mix of classes, scaled to its star count and shuffled
  onto the stars by the seed, so each class's system deck has a known size. The default mix is
  2 : 2 : 1 : 1 : 1 for M : G : K : A : B.

  | Map       | Stars | M (red) | G (yellow) | K (orange) | A (white) | B (blue) |
  | --------- | ----- | ------- | ---------- | ---------- | --------- | -------- |
  | 2 players | 31    | 9       | 9          | 5          | 4         | 4        |
  | 3 players | 42    | 12      | 12         | 6          | 6         | 6        |
  | 4 players | 55    | 16      | 15         | 8          | 8         | 8        |

  The mix is a game setup option. Mixes that thin out habitable or Rich worlds would make for
  harder games and richer mixes for easier ones. Difficulty presets wait on playtesting, together
  with the deck contents that decide what each class yields.

- **Entry hexes.** Each player's fleet enters from a hex on the map edge: opposite corners for 2
  players, two corners and the middle of the far edge for 3, all four corners for 4. Before a player
  has a colony, their entry hex is their only source of supply range.
- **Fair starts.** Each entry hex must have at least 4 stars within 8 hexes, and the counts for all
  players may differ by at most 1. The generator rerolls the map from the seed until this holds.
- 3 + player count **nebulae** (5–7), each 5–10 hexes, kept more than 3 hexes from every entry
  hex. Entering a nebula hex must be the first step of a move and ends it, so a ship crosses a
  nebula 1 hex per turn. A ship that starts its turn in a nebula leaves at full speed.
- Stars inside a nebula are always B (blue): young stars form in gas clouds.

## System decks

Each spectral class has its own deck of system cards. A card lists the planets orbiting a star:
for each one, a habitability class, a population cap, and possibly the Rich trait. The game seed
shuffles the decks at setup. The first time a star is explored, the top card of its class's deck is
drawn and stays with that star for the rest of the game.

The decks are authored data, the same every game (`packages/rules/src/cards.ts`). Each holds about
1.5× the number of stars of its class on a default 4-player map, so some cards go undrawn and
counting cards helps without making the late game certain.

| Class      | Cards | Empty | Character                                                                                 |
| ---------- | ----- | ----- | ----------------------------------------------------------------------------------------- |
| M (red)    | 24    | 1     | Plentiful but mediocre: mostly Marginal, Hostile and Barren, 2 Prime, the odd Rich Barren |
| G (yellow) | 22    | 0     | The best odds of Prime worlds                                                             |
| K (orange) | 12    | 2     | Mostly Marginal, an occasional Prime                                                      |
| A (white)  | 12    | 2     | Mixed habitability, a fair chance of Rich                                                 |
| B (blue)   | 12    | 2     | Barren and Hostile, often Rich, never Prime: industry stars                               |

- Cards hold 0–3 planets, mostly 1–2.
- Population caps by habitability: Prime 50–80, Marginal 20–50, Hostile 10–20, Barren 5–15.
- About 15% of planets are Rich, and no Prime world is Rich.
- If a custom spectral mix puts more stars of a class on the map than its deck holds, stars explored
  after the deck runs out are empty.

Because the decks are finite, players can reason about what is left in them. The server holds the
decks, so no client can see an undrawn card.

## Planets

| Class    | Growth per Production phase | Notes                                          |
| -------- | --------------------------- | ---------------------------------------------- |
| Prime    | +1 per 4 population         | Worth 3 VP                                     |
| Marginal | +1 per 8 population         | Worth 1 VP                                     |
| Hostile  | none                        | No VP; can be settled                          |
| Barren   | none                        | No VP; needs the Pressure Domes tech to settle |

- Each planet has a population cap. Population above the cap at the end of a Production phase is lost.
- A **Rich** planet doubles the Output of its colony.
- One colony per planet, owned by one player.

## Turn sequence

1. **Orders.** Every player gives orders in secret. A player can revise their orders freely until
   they press End Turn. Once all players have submitted, there is no undo.
2. **Movement.** All fleets move at the same time.
3. **Exploration.** Exploration hazards are resolved first, then system cards are drawn for newly
   explored stars.
4. **Combat.** Battles are fought at every star with hostile warships.
5. **Colony attacks.** Fleets attack enemy colonies in systems they now hold.
6. **Unloading.** Transports unload population onto planets.
7. **Production.** Every 4th turn only: see Production.

In hotseat, a "Pass to Player N" screen hides everything between players. Each player sees only
their own fog of war while giving orders, and the turn's results play back for everyone after
resolution.

## Movement

- Ships move freely across the hex grid, with no fixed lanes.
- Starting speed is 2 hexes per turn. Drives research raises it to 3, then 4, then 6.
- **Fixed destinations.** A fleet leaving a star or its entry hex must name a destination star,
  and may add waypoint stars. The engine plots the route that takes the fewest turns, counting
  nebula slowdowns, and moves the fleet along it each turn without further orders.
- A fleet in deep space takes no orders: no new destination, no split, no merge, no unload. A fleet
  that ends a turn in a star hex, including one it passes through or is stopped at, can be given a
  new destination or told to hold there. Without new orders it carries on toward its destination.
- A fleet can't name the star it is leaving as its destination.
- Every ship is bound by fixed destinations, Scouts included. The Subspace Comms technology lifts
  the rule.
- Destinations are secret. Opponents see a fleet move but not where it is going.
- **Interaction happens only at stars.** Fleets in deep space ignore each other. A fleet that enters
  a star hex holding enemy ships ends its move there.
- **Supply range.** Warships and Transports must stay within 8 hexes of a friendly colony. Scouts
  have no limit. Drives research extends the range and then removes it. The whole route is checked
  when the order is given. If supply shrinks later, the fleet still flies on to its destination.
  The engine tracks range and draws it as an overlay. There are no range markers on the map.
- **Fleets awaiting orders.** The fleet list puts fleets at a star with no orders and no route at
  the top, and the map rings them, so none is forgotten. A continuing route or a hold counts as
  orders. Fleets in deep space can't take orders, so they never count as waiting.
- **Sleeping fleets.** A player can put a fleet that is meant to stay put, such as a garrison, to
  sleep. It sinks to the bottom of the list and stops counting as waiting. It wakes by itself when
  an enemy fleet is seen within 3 hexes, which is close enough to arrive within a turn or two at
  starting speeds. Sleep is a client-side flag stored with the hotseat save, not an order, so it
  never reaches the engine or other players.

## Exploration

- A star becomes explored for a player when one of their ships ends its move there.
- **Hazard.** Unarmed ships (Scouts, Transports) exploring a star for the first time without a
  warship in the hex each risk loss: a 1 in 8 chance, rolled and logged per ship.
- Exploring reveals the star's planets and any enemy ships or colonies there. A colony's defenses
  are hidden, apart from a Planetary Shield.
- A second player exploring an already-drawn star sees the same card.

## Fog of war

Each player sees only what their own ships and colonies can see. The engine holds the full state and
gives every player a filtered view, so nothing hidden ever reaches their screen.

- **Scanners.** A player sees enemy fleets and colonies only within scanner range of their own
  assets: 2 hexes from a Scout or a colony, 1 hex from any other ship.
- **Detail.** An enemy fleet's exact ships are shown only to a Scout within 2 hexes, or to a fleet or
  colony at the same star. Any other sighting shows a size band: small (1–3 ships), medium (4–10)
  or large (11+).
- **Long-range sensing.** A Scout learns how many planets orbit every unexplored star within 2
  hexes, but not what they are. That lets players judge a star before committing a fleet to it.
- **Memory.** An enemy fleet that drops out of sight stays on the map as a ghost marked with the turn
  it was last seen, until the player's scanners see that hex again. Enemy colonies stay marked the
  same way.
- **Unexplored stars.** An enemy colony at a star the player hasn't explored shows only as enemy
  presence at that star. Its planet and population are revealed by exploring.
- **Colony secrets.** An enemy colony's Industry and batteries are hidden. Batteries are revealed by
  attacking them, and the attacker remembers what it found. A Planetary Shield is always visible.
- **Battles.** Each side in a battle sees every ship the enemy brought to it. A player with scanners
  in range of a battle they aren't in learns only that a battle happened there.
- **Destinations and stances** of enemy fleets are always hidden.
- **Scores.** Other players' Victory Points stay hidden until the game ends. Eliminations are
  announced to everyone.

## Population and Transports

- Population is counted in whole units.
- A Transport carries 1 unit of population. It is built at a colony during Production and loaded
  there.
- Ships built during Production leave as a new fleet at the colony's star. Production is the last
  step of the turn, so that fleet first takes orders on the next turn.
- A colony can load its whole population into Transports. It is left with no population and no
  Output but keeps its planet.
- Transports found new colonies, top up existing ones, or move people between planets, including
  planets in the same system.
- A Transport destroyed in space kills its passengers.
- A Transport can unload only onto a planet in the hex it occupies, and is removed once it unloads.
- An unload order names a planet the player has already explored. A fleet can move to that star
  and unload in the same turn. The unload fails if the fleet is stopped before reaching it.
- A fleet can also unload at the star it starts the turn at and fly on: the unloading Transports
  leave the fleet before it moves and stay behind to land. The orders panel shows them as gone from
  the fleet at once.
- One fleet can unload onto several planets in a turn, up to the Transports it carries in all.
- If several players unload onto the same unclaimed planet in the same turn, all of them fail and
  their Transports stay loaded.
- Transports never have to unload and can stay in space as long as their owner wants.
- **Carrying Industry.** A Transport can carry 1 Industry instead of 1 population. It loads at a
  colony during Production, which removes that Industry from the colony, and unloads only onto one
  of its owner's colonies, where the usual Industry cap applies. A Transport carrying Industry can't
  found a colony. It costs the same as any Transport. A conquered colony can't ship Industry out.

## Production

On a Production phase every colony, one at a time:

1. Grows its population.
2. Earns Output: 1 per unit of population plus 1 per Industry installation, doubled on a Rich planet.
3. Builds Transports for emigration.
4. Spends its Output on ships, Industry, defenses and research.

Rules:

- A colony can't have more Industry than it has population until the Heavy Industry tech lifts
  the cap.
- A colony can't borrow Output from another colony to build an item. Several colonies can pay toward
  the same technology.
- Unspent Output is lost.
- New ships appear in the system of the colony that built them.

## Research

Drives and Industry have 3 levels and Arms has 4. Most levels offer two technologies, usually a
cheaper modest one and a pricier strong one. Buying any technology at one level opens the next level
of that track.

| Track    | Level 1                                                                               | Level 2                                                                             | Level 3                                                                 |
| -------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Drives   | Ion Drive: speed 3 · Supply Relays: supply range 12 · Courier Drives: Scouts +1 speed | Fusion Drive: speed 4 · Deep Space Logistics: unlimited supply range, needs speed 3 | Warp Drive: speed 6 · Subspace Comms: fleets can be re-ordered anywhere |
| Arms     | Defense Battery · Cruiser                                                             | Heavy Battery · Dreadnought                                                         | Fortress · Fire Control: a second shot after a miss                     |
| Industry | Pressure Domes · Hydroponics: higher population caps                                  | Heavy Industry: 2 Industry per population · Arcologies: caps raised again           | Automated Industry: no Industry cap                                     |

Arms level 4 offers Hardened Hulls (each shot from an enemy without Fire Control has a 50% chance
of having no effect) and the Planetary Shield.

Starting numbers, to be tuned in playtesting:

| Technology           | Cost                     | Needs          | Effect                                      |
| -------------------- | ------------------------ | -------------- | ------------------------------------------- |
| Ion Drive            | 30                       |                | Speed 3                                     |
| Supply Relays        | 15                       |                | Supply range 12                             |
| Courier Drives       | 10                       |                | +1 speed for fleets made only of Scouts     |
| Fusion Drive         | 60, 45 after Ion Drive   |                | Speed 4                                     |
| Deep Space Logistics | 40                       | Ion Drive      | Unlimited supply range                      |
| Warp Drive           | 100, 75 after Fusion     |                | Speed 6                                     |
| Subspace Comms       | 50                       |                | Fleets in deep space take orders            |
| Defense Battery      | 15                       |                | Build Defense Batteries                     |
| Cruiser              | 30                       |                | Build Cruisers                              |
| Heavy Battery        | 40, 30 after Defense     |                | Build Heavy Batteries                       |
| Dreadnought          | 70, 55 after Cruiser     | Heavy Industry | Build Dreadnoughts                          |
| Fortress             | 80                       | Heavy Industry | Build Fortresses                            |
| Fire Control         | 60                       |                | Warships fire a second shot after a miss    |
| Hardened Hulls       | 80                       |                | Half of hits on your ships fail             |
| Planetary Shield     | 100                      |                | Build Planetary Shields                     |
| Pressure Domes       | 20                       |                | Transports can settle Barren worlds         |
| Hydroponics          | 40                       |                | Population caps +25%                        |
| Heavy Industry       | 50                       |                | Industry cap 2 per population               |
| Arcologies           | 60, 45 after Hydroponics |                | Population caps +50% (replaces Hydroponics) |
| Automated Industry   | 80                       |                | No Industry cap                             |

- A level opens once a technology from the level below was owned at the start of the Production
  phase, so a player can't climb two levels in one phase.
- A payment can't exceed what a technology still costs. A technology completed in a phase can be
  used for builds in that same phase.
- Fire Control applies to warships only, not batteries. Hardened Hulls protect ships only, not
  batteries, and don't work against a shooter who has Fire Control.
- Research is private: players see only their own technologies.
- Checked in simulation: a player who puts half its Output into one track reaches that track's top
  tier around turn 28 (Drives, Industry) or 32 (Arms) of a Standard game. Players who spread their
  research rarely get there, which is intended.

- **Two costs.** A technology has a one-time research cost. A ship or defense technology grants
  the ability to build that unit, and every unit built afterwards has its own price.
- **Paying over time.** The research cost can be spread across several Production phases. The
  technology becomes usable in the phase its last payment is made.
- **Pooling.** Several colonies can pay toward the same technology.
- **Discounts.** Some technologies cost less if the player already owns a related one, for example
  Fusion Drive after Ion Drive.
- **Cross-track links.** A few technologies need one from another track, for example Dreadnought
  needs Heavy Industry. There are 2–3 such links in the whole tree.

## Ships and defenses

| Unit             | Role                                                            | Unlock |
| ---------------- | --------------------------------------------------------------- | ------ |
| Scout            | Fast, unarmed, long scanner range, no supply limit              | Start  |
| Transport        | Carries 1 unit of population, unarmed                           | Start  |
| Frigate          | Light warship                                                   | Start  |
| Cruiser          | Medium warship                                                  | Arms 1 |
| Dreadnought      | Heavy warship                                                   | Arms 2 |
| Defense Battery  | Light colony defense                                            | Arms 1 |
| Heavy Battery    | Medium colony defense                                           | Arms 2 |
| Fortress         | Heavy colony defense                                            | Arms 3 |
| Planetary Shield | Makes attacks on the colony much less effective; one per colony | Arms 4 |

Warships and batteries come in three classes, and the combat matrix works by class: a Defense
Battery fights like a Frigate, a Heavy Battery like a Cruiser, and a Fortress like a Dreadnought.
Batteries are cheaper than the warship of the same class because they can't move.

- A colony can have any number of batteries. Batteries can't move.
- Units of the same owner in one hex can be grouped into a fleet and given orders as one.
- A star hex can hold any number of ships.

**Prices.** Starting prices: Transport 1, Scout 3, Frigate 6, Cruiser 12, Dreadnought 24,
Industry 4, Defense Battery 4, Heavy Battery 8, Fortress 16, Planetary Shield 20. Prices rise steeply with size. Transports are very cheap, because population moves one
unit at a time. Prices are tuned against colony income: an average colony affords about one Frigate
per Production phase. A unit is paid for by one colony in one phase, and unspent Output is lost, so
only a large colony can build a Dreadnought. That pushes players to grow a strong capital.

## Combat

- A battle is fought at every star where more than one player has ships and at least one of them
  has warships. With three or more players at one star it is a free-for-all.
- A battle is a series of rounds, at most 10 per turn. In each round every warship picks an enemy
  target and rolls one d6 against the matrix. All hits in a round land at the same time. A battle
  still undecided after 10 rounds carries on next turn.
- **The matrix.** A roll at or under the number kills the target. Starting values, tuned in
  playtesting:

  | Attacker \ Target                | Unarmed   | Light | Medium | Heavy     |
  | -------------------------------- | --------- | ----- | ------ | --------- |
  | Light (Frigate, Defense Battery) | 1–4       | 1–2   | 1      | no effect |
  | Medium (Cruiser, Heavy Battery)  | 1–5       | 1–3   | 1–2    | 1         |
  | Heavy (Dreadnought, Fortress)    | automatic | 1–4   | 1–3    | 1–2       |

- **Stance.** Orders are given in advance, so every fleet has a standing stance that the battle
  follows. A stance can be changed at any time, even in deep space.
  - **Target priority:** Warships first (the default) or Unarmed first. Shots go to the biggest
    class of the preferred kind and are spread across ships of that class.
  - **Retreat:** Never (the default), When losing (after a round in which the fleet's side lost
    more warships than any enemy), or Immediately (before the first round, if any enemy warship is
    present).
- A retreating fleet moves to the adjacent hex worst for it, chosen by the engine on the
  opponent's behalf, then flies automatically toward its owner's nearest colony or entry hex.
- A side whose warships are all gone loses its unarmed ships at that star, unless their stance
  lets them retreat.
- Fire Control (Arms 3) gives every warship a second shot at the same target after a miss.
- Hardened Hulls (Arms 4) give each incoming shot from an enemy without Fire Control a 50% chance
  of having no effect.

## Colony attack and conquest

- Attacking a colony takes an **attack order** naming it. It can be given together with a move that
  arrives this turn. It goes ahead only if no enemy warships remain in the system after the ship
  battle, and all of the attacker's warships at the star take part.
- Every battery (Defense, Heavy and Fortress) must be destroyed before a colony can be taken.
  Batteries fight with the same matrix, firing back at the attacking warships, for up to 10 rounds.
- **Planetary Shield.** Every shot at a shielded colony's batteries rolls on the matrix one class
  weaker than the attacker really is: a Dreadnought fires as a Cruiser, a Cruiser as a Frigate, and
  a Frigate has no effect. A shield slows a siege rather than preventing it. Frigates alone can't
  take a shielded colony, even one with no batteries: conquering it needs a Cruiser or Dreadnought.
- **Siege.** A colony with an enemy warship in its system is besieged. It can't build ships or
  Transports, but it can build defenses, Industry and research.
- **Conquest.** A conquered colony keeps its owner but gets a new controller: the conqueror. It
  produces Output and scores for its controller, and can build for them. Its population doesn't
  grow and can't be moved or mixed with the controller's own people.
- A conquered colony returns to its owner as soon as its controller has no warship in its system.
  A third player can take it by attacking it in turn.
- A player is eliminated only when they have no fleets and neither own nor control any colony. An
  owner whose colonies are all occupied stays in the game, since those colonies can revert.

## Victory

At the end of the final turn, each player scores:

- 3 VP for every Prime world they control
- 1 VP for every Marginal world they control

Hostile and Barren worlds feed the economy but score nothing. The highest score wins. A player who
eliminates every rival wins immediately.

**Alternative victory (setup option).** Setup can add a sudden-death goal: the first player to
control a set number of Prime worlds, or to reach a set total population, wins at the end of that
turn. If several players reach it in the same turn, the one furthest past it wins, then the higher
score. Default targets: 5 Prime worlds, or 160 / 165 / 165 total population for 2 / 3 / 4 players.
A goal should be hard to reach: in simulation about one Standard game in five ends on it. More
players means more chances to reach it, so the targets barely rise with player count. Setup can
change the target.

A player controls a planet if they have a colony on it, have conquered a colony on it, or hold an
unoccupied planet with a warship in its system.

## Architecture

The repo copies patterns and selected code from Open ASL. It doesn't share packages with it.

- TypeScript in strict mode, in a pnpm monorepo.
- `packages/rules`: a pure, deterministic rules engine. State plus orders plus seed produces the
  next state and a log. No I/O.
- `apps/web`: React 19 for the interface and PixiJS 8 for the hex map.
- Vitest for tests.
- Firebase, with the server running the engine, arrives in milestone 2.
- Licence: AGPL-3.0 with the Commons Clause.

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

**The board.**

- A static starfield in three depth layers, drawn once per game from the seed.
- Nebulae are soft procedural clouds from the seed, over the nebula hexes, with a faint outline
  around each nebula region so the movement cost stays readable.
- The hex grid is always visible but faint, and brightens along a planned route.
- Star size scales with spectral class, B largest and M smallest, with a soft glow.
- Each explored star shows one pip per planet: colour for habitability, size for population cap,
  and a ring for a rich planet. Hovering a star gives the exact numbers.
- Three states of knowledge: an unexplored star is a hollow outline, current information is solid,
  and stale information (an old colony or presence sighting, or a remembered fleet) is dashed and
  faded, with the turn it was seen.
- Supply range is a dotted contour in the player's colour.
- A colony's defences are marks on its ring: a tick per Defense Battery, a longer tick per Heavy
  Battery, a heavier outer ring for a Fortress and a dome arc for a Planetary Shield, shown only
  when the viewer knows them.
- Motion is ambient only: nebulae drift, stars twinkle and the selected fleet pulses. Nothing
  animates a game state change. All motion stops under `prefers-reduced-motion`.

**The interface.**

- IBM Plex, self-hosted: Plex Sans Condensed for labels and text, Plex Mono for numbers.
- Selecting a star pins a system card to the top of the side panel, styled like card stock, with a
  row per planet.
- Ships, installations and Industry appear as chits in panels and cards, after the cardboard
  counters of 1970s wargames: a rounded square in the owner's colour, inked technical line art,
  the count in the corner and the unit name in ink on a cream band, with a hard offset shadow.
  Chit ink keeps at least 4.5:1 contrast on every player colour, and a test holds it there.
- The line art is original to Driftward, single-colour SVG.
- The map shows fleets by player shape, not by chit: a chit is unreadable at marker size.
- Every screen shares one set of cardboard controls. Buttons are die-cut card with the chits'
  offset shadow and press flat to cream when chosen. Small choices are segmented button rows.
  Counts are −/+ steppers on a cream strip that also take typed numbers.
- The orders panel pins the system card and the selected fleet at the top, with Fleets, Colonies,
  Research and Log tabs below. A sticky footer shows the order count with any errors and End
  turn, and opens the list of this turn's orders.
- Split off turns a fleet's chits into steppers that pick the ships for a new fleet. Split creates
  it at once, named after its parent (f1+1) until the turn resolves and it gets a real id, and both
  fleets take their own orders that turn. Undo split folds it back and drops its orders.
- Colonies build from a tray of chits: clicking one adds a unit, and a budget bar turns red when
  the spend passes Output.
- Each colony header is a band in its star's spectral colour, with a habitability pill, Rich, and
  the Output still unspent. One colony is open at a time. Opening a colony rings its hex on the map
  with a pulsing outline, and clicking a star you hold opens its colony (and switches to the
  Colonies tab when no fleet of yours is there to select).
- Research is planned once per player, not per colony. The Research tab pins an ordered plan above
  a tree of the three tracks, coloured per track, with each level's unlock rule written between
  levels, cross-track requirements tagged, and discounts shown. Clicking an open technology adds
  it to the plan. Each colony only sets how much Output goes to research; the client fills the plan
  from the top and writes each colony's share into its build order, never paying past a
  technology's cost. Progress bars show what is paid in solid colour and this turn's payments
  striped. The plan is kept with the hotseat session and drops technologies once researched.

## Deferred

Ideas set aside for later:

- An **emigration bonus**: extra population gained when a colony sends Transports away.
- **Destroying population** at an enemy colony with warships.
- Computer opponents.
- Formal diplomacy and trade.
- **Per-ship damage**: ships that absorb hits until a damage total is reached, instead of being
  destroyed by one hit.
- **Layered screens** that must be worn down before a hull or planet takes damage.
- **Per-weapon targeting**, with separate weapons on one ship each choosing a target.
- **Ring-fenced research funds**: Output set aside for one research track that only that track can
  spend.
- **Asymmetric starts**: starting positions with different advantages.
- **Home-defence ships**: cheap warships without star drives that can never leave the system that
  built them, one per class (light, medium, heavy).
- **Terraforming / climate control**: raising a planet one habitability class.
- **Scorched earth**: a defender destroying a colony's own Industry while it is being attacked.
- **Breaking off** a colony attack before all batteries are destroyed.
- **Decoy fleets**: cheap empty fleets that disguise real strength.
- An **opening budget** of Output to spend before turn 1 on extra ships or a first technology.
- **Sensing on turn 1**: Scouts sense nearby stars from the start of the game, not only from turn 2.
