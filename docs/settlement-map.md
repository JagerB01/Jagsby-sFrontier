# Settlement Map

Interact with a Map Table to open the Diplomacy Map centered on your position.
The map controls are on the left. Hover or focus a POI pin to see its information
beside it.

## Provinces and capitals

Village Charter → Diplomacy → Provinces shows the current charter's province,
its capital and its bounds. When a province has no capital, a settlement owner
can designate their settlement once it reaches Development 10. Before a rename,
the map and Provinces tab show a standard name assigned from the province's
coordinates. The capital's current owner can rename the province. The saved
name stays with the province if the capital is removed.

The detailed map uses the Capital icon for a designated capital. In the
Overworld, the first press of − switches to Province icons for squares with
registered settlements or discovered landmarks. Press Fit or zoom back in
past that step to return to individual pins. Province artwork follows the
center of its square to the nearest map pixel. Centers that share a pin cell
use separate pages. Hover or focus a province icon to see its name, capital
and the sum of the Development levels of all settlements in that province.

## Pins and hover information

Settlements and world spawn use small pins. Hover or focus a pin to reveal its
full artwork in the map. Charter settlements use the Village icon and surveyed
landmarks use their own icons, visible at rest. World
spawn reveals the gold compass star. Expanded artwork stays inside the map
border, and hovering keeps the original pin's hit area.

The tooltip stays inside the map and opens on the left when it cannot fit on
the right. It sizes to the rendered text and displays the point’s X, Y
(elevation) and Z coordinates. Settlement
details also include the name, biome, Development and owner. The map reads the
configured world spawn on each request and shows its pin when it falls within
the Overworld view.

X increases to the right and Z increases downward. The grid lines show their
world coordinates in blocks, rounded to the nearest block. The labels update
as you zoom, pan or change dimensions. The 240×150 UI-pixel map
rounds positions to the centers of 6×6 UI-pixel cells, within three UI pixels
per axis of the projected position when the cell is free. A discovered vanilla
village within 80 horizontal blocks of a Charter is represented by the Charter
pin at every zoom level. Other surveyed landmarks
that share a pin cell with a settlement appear in its tooltip as a row of
icons, one per landmark type. If two settlements share the cell, the nearest
one gets the landmark. Zoom in to see individual landmark pins once their
positions resolve to separate cells. Other overlapping pins use the nearest
free cells and show their actual coordinates in their tooltips. Once a page
fills up, the POI page control shows the remaining pins.

## Province and zone lines

Gold lines show the Overworld’s 2,048 × 2,048 block provinces, aligned to
multiples of 2,048 on X and Z. At very wide zooms the map omits intermediate
borders to keep lines legible. Zoom in to see the individual province boundaries.

Teal lines show the square MineScape zone boundaries from Heartlands through
Blackreach. They follow the same distances from the Overworld origin as the
settlement founding rules. The map rounds zone lines to its six-pixel grid.

Use **Province Lines** and **Zone Lines** at the top of the map to show or hide
each layer. A newly opened map starts with province lines on and zone lines
off. Both choices are kept while navigating, refreshing or switching dimensions
within that map session. The controls appear in the Overworld.

A province with a player-owned capital is shaded in that player's diplomacy
color. The Standard color uses neutral shading. Ownership shading stays
visible when province boundary lines are turned off.

## Landmark survey

With Habitations 1.0.6 and Frontier 0.0.171, a newly generated Illager site
adds a pin when a player comes within 48 blocks of its discovery marker.
The marker is removed after Frontier saves the pin or confirms the site was
already discovered. Use Clapping to find Habitations sites generated before
the update.

Use the Clapping emote in the Overworld to survey villages, trial chambers,
ancient cities, desert and jungle temples, strongholds, ocean monuments,
trail ruins and Pillager Outposts. With Habitations 1.0.5 loaded, surveys also
recognize Illager Hamlets, camps, watchposts, watchtowers, fortresses, castles
and mines. The survey uses built features that remain after the mobs spawn.
The bell plaza used by both cobbled and illager hamlets only counts as an
illager site when the survey finds nearby illager buildings.
With Myths & Magic 1.0.19 loaded, surveys recognize Abandoned
Graves, Altercult Lairs, Arid Remnants, Coven Ruins, Polar Dungeons,
Sanctuaries, Scrubel Treasure Piles, Sparkling Geodes, Sparkling Towers and
Tower Ruins.

Surveys check loaded blocks within 48 horizontal blocks of where you clap, up to 128 blocks
below and 48 blocks above. The scan runs over multiple ticks. A bell alone
can flag a possible village. The survey skips clue blocks recorded as
player-placed since tracking began. Older placements, moved blocks, and
structures with missing clues can still affect results. Discoveries use the
matching POI artwork and are shared across the world. Refresh or reopen the
map after a survey finishes. New Trial Chamber pins require nearby tuff bricks
and copper grates. Previously saved pins carry over.

After saving new landmark pins, Frontier sends one
`jagsby_frontier:season_poi_discovered` script event per discovery with the
player's ID and a POI ID made from the Overworld dimension, landmark kind,
and saved block coordinates. Automatic Habitations discoveries credit the
closest player within discovery range. MineScape 1.6.2 can use these events
for season credit. The clap survey also works with Frontier alone.

## Controls

- Opening the map or pressing **Fit** centers a 4,096 × 2,560 block view on the
  position and dimension where you opened the Map Table. The view is two
  provinces wide.
- +/− zoom. On controller, D-pad Up/Down also zooms.
- < / > pan west/east. N/S pan north/south.
- Dimension cycles through the available dimensions and shows an overview of
  points in the selected dimension.
- Refresh rereads world data. Back returns to Diplomacy.

The map reads the settlement registry and saved landmark discoveries. Opening
the map does not initiate a scan or write world data.
Hover and focus operate locally without submitting the form. Zoom and pan
replace the form with a fresh viewport.

Automated checks cover projection, collision handling, the generated marker and info
box geometry, and the form payload. Verify hover artwork, controller focus
and coordinate legibility in Bedrock before relying on them in-game.
