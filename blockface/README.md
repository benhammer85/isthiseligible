# BlockFace builder

A web app for designing letters and shapes with the BlockFace modular stamp kit. You drag the kit's 24 pieces onto a 10 mm grid, split a design into stamping passes, and preview the print. A step-by-step build guide, with a 3D view, walks you through putting each letter together.

It is plain HTML, CSS and JavaScript. There is no build step and no server.

## Run it

- **On a computer:** open `index.html` in a browser. Everything works from the file, except the offline/home-screen install, which needs a web address.
- **Online:** https://benhammer85.github.io/blockface/ (GitHub Pages, from the `benhammer85/blockface` repository).
- **On a phone:** the folder has to be served from a web address, like the one above, or Netlify, or any static host. Open that address on the phone and choose *Add to Home Screen*. It then opens like an app and works offline.
- **Locally with a server:** run `python3 -m http.server` in this folder and open `http://localhost:8000`.

## Your prints, and a new print in three steps

The app opens on **Your prints**: everything you have hearted or stamped, newest first, with tabs for *All*, *♡ Hearts*, *Stamped* and *Boards* (your own named groups, like *Christmas cards*). Tap ♡ on any card to heart or unheart it; tap a card to open it.

**+ New print** walks through three steps, with a bar along the top showing where you are:

1. **Words.** Type them (a new line in the box is a new line on the print), or tap a suggestion.
2. **Look.** Twelve versions of your words to choose from by eye. **↻ Shuffle** deals twelve more; **← Last 12** brings the previous ones back. The **Keep** buttons lock what you like, after the Coolors palette app: keep *Letters* and Shuffle changes only inks, tricks and borders; keep *Inks* or *Border* the same way. ♡ any card to save it without leaving the screen. Tap a card to see it big, with what it is, its size and about how many presses it takes. **Fine-tune** opens the letters (drawn in each style), the two inks, the tricks (Carved, One accent, Overprint, Doubled, Two-tone, Curves, Vowels, Big first, Waves, Random turns, Echo), the layout and the border as swatches; *All options…* opens the full print maker on the same look. Add it to a board from there too.
3. **Stamp.** **Stamp this** puts it on the board in stamping order and opens the step-by-step guide. When you press Done it is in Your prints, marked stamped.

Your prints live in this browser. **Menu → Back up your prints** saves them (and your boards) to a file; **Restore a backup** brings them back on another phone or computer. Likes from earlier versions become hearts.

The header keeps four buttons: **Your prints**, **+ New print**, **Board ▾** and **Menu**. *Board ▾* holds the tools for working by hand: the board itself, the **Print maker** (every option on one page, below), the Library, Patterns, the stamp steps for what is on the board, and the proof.

## The print maker (every option on one page)

Open **Board ▾ → Print maker**. Type your words (Enter starts a new line), then pick:

- a lettering style and size (1×, 2× or 3× poster letters);
- a **layout**: *Lines, centred*; *Single letter*, the first letter alone on plenty of paper with your words as the pencilled title; or *Composition*, where big letters are tilted and turned and overlap, with one smaller letter in a second ink (in the manner of wood-type posters). **New arrangement** deals a new one;
- **colour**: an ink and a second ink from black, vermilion, coral, marigold, green, blue and navy, used as *all in the first ink*, *lines take turns*, *last line in the second ink*, or *two-tone letters* (each letter's pieces split between the two inks, the way you would stamp a T's stem in red and its bar in black);
- **Echo the last line** repeats it close underneath in the other ink; **Waves** adds one or two rows of wave curves under the words, one half ring per stamping;
- **Pencil line** (for example *3/20*) writes the edition under the print on the left and the title on the right, as printmakers do in pencil (shown in the preview, not stamped);
- **Show where pieces meet** draws the hairline of paper left where pieces of one ink touch, as the real stamp prints;
- one of six borders, or **Shuffle** for six new ones (random borders are checked before you see them: no two stampings overlap, the repeats sit evenly, and the corners are square-ish and in scale with the edge), or **No border**, and the border's ink.

**Surprise me** deals a new style, layout, inks and border for your words. **Today's idea** is a surprise picked by the date, so it stays the same all day. **Remix** keeps your words and layout and changes two things (inks swapped, colours, letters, arrangement, border, waves, echo or one of the print tricks below), and says which. **← Back** and **→** step through what you have seen; **♡ Like** keeps a design in *Your likes* (in this browser), where a tap brings it back and × removes it.

**Print tricks** (Colour section), new ways to print the TypeBook's letters without changing them. Surprise me picks one about every other time and says what it chose:
- **Colours → Curves in the second ink**: every curved piece in the second ink, every straight one in the first.
- **Overprint**: *Carved* stamps every letter again 2 mm down and right in the second ink, so the letters seem cut into the paper with a shadow (best with a dark second ink). Or the words stamped again in the second ink, 5 mm down and right (*Close*, like a risograph), or 10 mm sideways (*Doubled*, like a print that is slightly off).
- **One accent** (under *Colours*): everything in the first ink except one curved piece somewhere in the words, in the second ink. Remix or a new seed moves it.
- **Random turns**: a row or two of quarter rings under the words, each turned a random quarter and in either ink, like a Truchet tile. One stamp, pressed over and over, never the same pattern twice.
- **Big first letter** (Grotesque, Bauhaus, Lowercase): the first letter from the taller Curved style, in the second ink, on the same baseline, like a drop cap.
- **Vowels stand out**: vowels in the second ink; in Grotesque the O's swap for Bauhaus's taller ones.

**Ideas.** Under the words, a row of words and sayings to try: tap one to use it (↻ for more). Above the preview, **Tell it** takes plain words and changes the print to match, several at once: *say "good mood"* (or words in quotes) sets the text; a style name (*grotesque*, *slab* …), *tall* or *wide letters*, *bigger*; *tilted* or *one letter* for the layout; *overprint*, *doubled*, *carved* (or *shadow*), *one accent*, *random turns*, *big first letter*, *vowels stand out*, *curves*, *two-tone*, *one ink*, *echo*, *waves*; colours (*navy and coral*: the first is the ink, the second the second ink; *red border* for the border); *swap inks*, *new colours*; *wavy border*, *new border*, *no border*; *surprise me*, *remix*, *undo*. *No* or *without* in front turns a thing off. Tappable examples sit under the box.

The preview reads the right way round, and it shows the print size, the smallest paper it fits, and any characters the style lacks. **Show me the steps** (as **Stamp this** does) puts the print on the board in stamping order: each letter first ("the H"), then the border ("border stamp 3 of 12", "corner 1 of 4", "ruled line, bar 5 of 22"). It then opens Build. A letter or motif that needs more than three passes is split into rounds ("the W, round 2"). Undo brings back what was on the board before. **Construction sheet** draws it on dot-grid paper three ways (the pieces as outlines, half stamped, the print) with every part drawn on its 10 mm cells underneath, as a 200 dpi PNG.

## Using it

| Do this | Mouse / keyboard | Touch |
| --- | --- | --- |
| Add a piece | Drag it from the tray, or click it to drop it in the middle | Tap it, or drag it upward out of the tray |
| Move | Drag (snaps to 5 mm; change it under Menu → Grid) | Drag |
| Rotate 90° | `R` (`Shift+R` turns the other way) | Rotate |
| Step through angles (45° steps, plus the angles where a slanted piece's edges line up with the grid) | `A` | Angle |
| Flip horizontally | `F` | Flip |
| Choose the pass | `1` `2` `3`, or `P` to cycle | Pass |
| Copy / delete | `D` / `Delete` | Copy / Delete |
| Nudge | Arrow keys (`Shift` for 10 mm) | |
| Undo | `Ctrl+Z` | Undo |
| Pan / zoom | Drag the empty grid / mouse wheel | Drag / pinch |

- **One of each.** Each of the 24 pieces is a different shape, so a piece that is on the board turns grey in the tray. Turn on **Unlimited** for sketching. With **Passes** on, adding a piece that is already in use puts the copy in the next pass, because you can lift and reuse it.
- **Overlaps.** Overlapping pieces, or the same piece used twice, are outlined and named in a warning. If the overlapping pieces are in different passes, the warning turns into a note that the design is fine to stamp. **Auto passes** splits a design into as few passes as possible.
- **Hairlines.** With *Show where pieces meet* on, the preview leaves a hairline of paper where two pieces of the same press touch, as the real block prints. Where a later pass or press overlaps, it prints over those hairlines, so overlapping pieces show no lines.
- **Printed result.** This is a proof of the print, with a faint rubber-stamp ink texture on screen (exports stay crisp). *Black ink* prints everything in black; *Print inks* prints each piece in its ink: the ink Make gave it, or else its pass's ink (vermilion, blue, marigold) with overprinting where passes cross. The line under it gives the size and piece count, like the pencil note on a proof. It is mirrored by default, because a stamp prints the mirror image of its plate. You can show one pass at a time.
- **Library** (Board ▾) has four tabs:
  - **Letters:** all six TypeBook styles (Standard, Grotesque, Slab, Curved, Bauhaus, Lowercase), switched with the style tabs. **Size → Poster 2× or 3×** builds the letter two or three times as big: the letter is scaled, laid on the 10 mm grid, and each stroke filled with the longest straight bars that fit (#8, #1, #18, #15). Expect a blocky, poster-style letter that needs many stampings.
  - **Punctuation and accents:** after each style's TypeBook letters come characters built for the app from the same pieces: . , : ; ! ? ¡ ¿ ' " - + = ( ) ♥ and accented capitals (Ä Ë Ï Ö Ü, Á É Í Ó Ú, À È Ì Ò Ù, Ñ, Ç), lowercase too in the Lowercase style. They are sized to the style, so a 40 mm Grotesque word gets a 40 mm exclamation mark, and a comma or Ç hangs below the line. Marks are squares for ¨ (the i's diamond in Lowercase), the flat slanted bar (#23) for ´ and `, two quarter rings (#20) for ~, and a square tail for the cedilla. There is no & yet.
  - **Height → Tall, Taller, Tallest** and **Width → Wide, Wider, Widest** (Standard and Curved): stretched letters after the tall letters of Will Mower's Alpha-Set poster. Each letter is cut across where only upright strokes cross (or, for width, only flat ones); everything past the cut moves 20 to 80 mm and each stroke is lengthened with bars. An O becomes a long tube and an A gets long legs. A piece that is straight where the cut crosses it (the arm of a round corner) stays or slides, and bars fill in on its straight side. A C-shaped piece (#10, #11) is swapped for the two round corners (#19) that make the same shape when that gives a cut through an O or a U. An M lengthens its legs; X, Z and 7 get an upright stretch in the middle of their slanted strokes. For width, only strokes one bar thick are lengthened, so letters built from slants (M, N, V, W, X, Y, Z, K) and plain uprights (I, 1) keep their width. Make has the same two settings, used in the Lines and Single letter layouts; Surprise me and Remix sometimes pick them.
  - **Stagger → Top steps right / Top steps left** (Standard and Curved): one part of each letter steps sideways, like the long O on the Alpha-Set poster. Each letter is cut across near its middle where only upright strokes meet the cut. The top half moves 10 mm over, and each stroke is joined across the step by a slant stamp, 40 mm tall: #14 for a step right, #7 for a step left. An upright bar that crosses the cut is stamped as two shorter bars instead. Every letter steps at about the same height, so a word reads as one line. Letters with nowhere clean to step (B, K, M, N, R, S, X, Z and most figures) are stretched 40 mm instead, so the whole word stays 120 mm tall. It's in Make, in Fine-tune (*Staggered*) and in Tell it (*staggered*, *step left*, *no staggered*); Surprise me and Remix sometimes pick it.
  - **Stencil gaps** (every style): every stamp of a letter is pulled a little away from the letter's middle, so each seam opens into a clean 1–3 mm gap, like a stencil. It uses the same stamps; the gaps just show how each letter is built. It's in Make, in Fine-tune (*Stencil*) and in Tell it (*stencil*, *no stencil*); Surprise me and Remix sometimes pick it.
  - **Wavy:** forms made by rule from the round pieces. Half rings join end to end into one unbroken wave (#9 for small, a wave every 20 mm; #12 for large, every 30 mm). There is a wavy O and C with 1, 3 or 5 waves, a groovy S, an upright wavy line, rings, wave, zigzag and arcade borders, a sunburst, a daisy, a quatrefoil and a star burst.
  - **Repeat:** a quick repeat of a motif on the board (the full version is the pattern sheet below): whatever is selected on the board, or the whole board. Layouts are a row, a column, a grid, a ring, or a frame (copies running round the four sides, turned to face out). Each copy can be the same, turn 90°, go upside down every other time, mirror every other time, or (in a grid) shift every other row by half, like brickwork. *Two inks* alternates copies between pass 1 and pass 2 for a two-colour print. Each copy is its own group, so a pattern only ever needs the pieces of one motif. **Pattern** on the selection bar opens this tab.
  - **Draw:** paint squares on a 10 mm grid and tap *Suggest pieces*.

  Drawings are filled by the same engine (`js/solver.js`). It tries every piece in every orientation on the 5 mm grid, and keeps adding the piece that covers the most of what is left without spilling outside. It tries a few weightings and keeps the fill with good coverage and the fewest passes. The percentage shown is how much of the shape the pieces cover.
- **Letters.** These are the 216 letters and numbers from the TypeBook, in six styles. Tap letters one after another to spell a word: each one lands 10 mm to the right of the last. When a letter needs more than three passes, it is split into rounds of up to three passes, each its own group. Every letter remembers its group, so reusing a piece in a different letter is not flagged, because you stamp one letter at a time. The label under each letter says *One stamp*, *2 passes* or *3 passes*. *N passes or 2 kits* means it needs more than three passes with one kit.
- **Patterns** (Board ▾) opens the pattern sheet: a whole sheet of paper (A6 to A3, Letter or a 200 mm square, either way round) filled and framed, shown as it will print. **Surprise me** deals a new motif, repeat, inks and border (it retries until the sheet is well filled); **← Back** steps back through earlier sheets.
  - **Fill:** a motif (from the board, a wavy form, an icon or a single piece) repeated as a straight grid, brick, half-drop, mirrored four ways, pinwheel, random turns (Truchet-style tiles; *Shuffle* picks another layout) or a mandala. Inks can alternate by row, column or checkerboard.
  - **Border:** round the paper, or round whatever is on the board. **Shuffle border** picks a random edge motif, turn, spacing, corners, ruled lines and ink, keeping only borders that fit. An edge motif (turned to suit) runs along all four sides facing out, spaced evenly to fit, optionally mirrored at the middle so each side is symmetrical. A separate corner motif goes in the corners, and single or double ruled lines are built from the bars.
  - **Placement guide:** a 1:1 sheet with a dashed outline, a centre cross and a number for every stamping, as printed. Print it at 100% and use it under thin paper on a window or light box, or to mark positions. PNG (300 dpi) and SVG export the sheet itself; *Place on board* adds every stamping to the board as its own group.
  - Each stamping is one press of a motif, so a sheet only ever needs the pieces of one motif at a time. A motif that needs passes of its own keeps them.
- **Build.** This opens a step-by-step guide in the style of a brick-building instructions app:
  1. A parts list.
  2. One piece per step, with a callout showing the part, its angle and its pass, and the new piece dropping into place.
  3. "Ink and stamp" steps at the end of each pass, where earlier passes show as ink on the paper.
  4. A finished print at the end.

  The guide opens on the **plan**: dot-grid paper with every piece outlined in its ink, filling in with speckled ink as each stamping is printed; the plate's pieces show tinted, the new one outlined. **3D** switches to the 3D view (drag to orbit, pinch or scroll to zoom). **Sheet** makes the construction sheet for the board. Stamp steps name the ink. Stampings are ordered so all of one ink is stamped before the next, and the step where the ink changes says so in a dark banner (and buzzes on a phone).

  **Stamping mode** (top right) is for the table: big type and buttons, and a tap on the right of the picture goes to the next step, on the left back. While the guide is open the screen stays on (where the browser allows it).
- **Menu.** *How you stamp*: **piece by piece** (the default: each piece is inked and pressed by hand, so the paper shows the board exactly as laid out; nothing is mirrored, any piece can be reused and overlaps are fine, and Build gives one step per press, all of one ink before the next) or **whole block at once** (pieces set together and pressed as one: the proof is mirrored, and passes, kits and overlap warnings apply). *Your kit*: one kit or two (with two, a piece can appear twice in one pass, so letters need fewer passes), and the ink pads you own (Make and Surprise me offer only those). Save designs in the browser, export at 1:1, import a design from JSON, or clear the board.
  - **SVG:** sized in millimetres.
  - **PNG:** 300 dpi, with the resolution stored in the file, so it prints at true size.
  - **JSON:** the design file, which you can import again.

  Exports match the preview's mirror and pass settings.

## Where the data comes from

`js/data.js` is generated; don't edit it by hand.

- **Pieces:** the 24 outlines are read from `source/BlockFace_lasercut.dxf`. That's the same file as the SVG on Printables, as a DXF. The outlines are flattened to points every 0.02 mm and moved so each one starts at its own top-left corner.
- **Letters:** the TypeBook's diagram pages hold each letter's piece outlines as vector paths. `tools/match.py` does this for every closed outline:
  1. Finds the page scale.
  2. Compares the outline with every piece in every orientation: 45° steps, flipped and unflipped, plus the angles that make a slanted piece's edges horizontal. For example, the thin slanted bars are used at 26.57°.
  3. Keeps the best match if it covers at least 85% of the shape. Two outlines that are really two pieces drawn as one are split into a pair of pieces.
  4. Snaps positions to the 5 mm grid when they sit within 1.5 mm of it.

  The Slab B, for example, comes out exactly 50 × 60 mm, matching the TypeBook's 60 mm type height.

### Letters to check by hand

The tools matched 845 pieces across 216 letters. The red-shaded areas in the TypeBook are where two pieces overlap, so some outlines are two pieces drawn as one. `tools/rematch.py` re-matches those as overlapping pairs, and `tools/wfix.py` builds the lower half of the Standard and Curved **W** from two V pieces (#6) 20 mm apart, stamped in two passes. The Slab **K**'s top-right serif is the square (#15) overlapping the arm.

The lowercase **s** could not be matched from the book (half of it fits no piece), so it was fitted to the book's drawing by hand: two half rings (#9) turned 11.3° off square for the top and bottom, and Slant bar A (#21) as the spine, overlapping both, so it is its own pass. It covers the book's s to within about 1 mm. Checked against the book page by page, two more letters were corrected: the Slab **J** now has its full bowl (a tall half ring, #12, where the matcher had put a quarter ring), and the Grotesque **C**'s lower quarter ring is lined up with the half ring above it.

A full check of all 216 letters against the book's drawings (each letter overlaid on its book outline and scored by how much they share) found and fixed:

- **Gaps between stacked pieces.** The bottom pieces of 21 Standard and 7 Curved letters (A B C D E F G J L O Q S U Z, and 0 2 3 5 6 8 9) sat 2–3 mm too low, leaving a thin gap the book doesn't have and making the letters 82–83 mm tall instead of 80.
- **Lowercase c** was an exact copy of the o. It is now two half rings with a square on the left, open on the right as in the book.
- **Bauhaus E** had two closed bowls. It is now two half rings, a short bar and a square arm.
- **Slab W and V** had their diagonals too far apart, the **K**'s lower serif was too far right, and the **P**'s foot serif was too wide.
- **Bauhaus 0**'s slash now leans the book's way, and the **8**'s two bowls are spaced evenly.

Every letter now covers its book drawing by at least 90% (the median is 96%). What's left is the book's slightly heavier print edge, not the pieces.

**Combination** is a seventh style, made for this kit rather than taken from the TypeBook. It follows Josef Albers' idea of a "combination type" built from a few basic shapes. Every letter sits on one 10 mm grid at 30 × 50 mm, and is made from bars and squares, the round corner (#19), the square corner (#22), and, for the diagonal letters, the V (#6) and Slant B (#14). One rule gives it its look: only the top-left and bottom-right corners are ever round, so every letter leans the same way. It takes 4 stamps a letter on average. M and N are shaped like a lowercase m and n, as in Albers' alphabet; W, X and Z each have one overlapping stamp. Punctuation and accents are added the same way as for the other styles. The letters are in `js/combo.js`.

Every style has all 26 letters and 10 figures. The TypeBook has no **& @ # %**, so those are left out (Make says so when you type them).

Every other letter matched, but a match only means the outline fits a real piece. Some letters may still deserve a look against the book.

### Rebuild the data

Punctuation: edit `tools/shapes_src.js`, then run `node tools/make_shapes.cjs`.

Letters:

```bash
pip install ezdxf svgelements shapely pillow   # and poppler-utils for pdftocairo
tools/make_data.sh path/to/BLOCKFACE_-_TYPEBOOK.pdf
```

The TypeBook is at https://cdn.shopify.com/s/files/1/0321/4042/7399/files/BLOCKFACE_-_TYPEBOOK.pdf. The script also writes check images, `gallery_<style>.png`, to a temporary folder.

## Tests

`tests/e2e.cjs` drives the app in Chromium with Playwright, on a laptop-sized window and an iPhone 13 viewport:

```bash
node tests/e2e.cjs
```

It checks:

- snapping of drops and moves at 5 mm and 10 mm
- rotation and flipping
- the slanted-bar angles
- the one-of-each limit and Unlimited
- overlap warnings and Auto passes
- the size readout
- the preview mirror
- SVG and PNG size at 1:1, including the PNG's 300 dpi chunk
- save and load
- JSON round trip and bad-file handling
- undo
- the 216-letter gallery and spelling a word
- filling a painted shape (exactly, in one stamp)
- the build guide, its plan view and named inks
- Make a print: waves, echo, two-tone, composition, print tricks (curves, overprint, carved, one accent, random turns, big first letter, vowels), word ideas and Tell it, Surprise me, Back and likes; Your prints and New print (twelve looks, hearts, Keep, Last 12, Fine-tune, boards, Stamp this, backup); pattern sheet Surprise me and Back
- the phone layout and touch controls

## Files

```
index.html            page and layout
css/app.css           print-shop styles: paper, ink, three inks (always light, whatever the system theme; phone first; three columns from 900 px)
js/data.js            generated pieces and letter templates
js/geometry.js        piece transforms, overlaps, pass planning
js/app.js             the editor
js/view3d.js          small canvas 3D renderer for the build guide
js/build.js           step-by-step build guide
js/sheet.js           pattern sheet: fills, borders, placement guide
sw.js, manifest.webmanifest, icons/   home-screen install and offline cache
js/solver.js          fill-a-shape engine (shapes, drawings)
js/make.js            Make a print: typesetting, composition, inks, inspiration, your prints
js/flow.js            Your prints (home) and the three-step New print
js/modular.js         dot-grid plan view and construction sheet
js/shapes.js          generated punctuation (used when Make sets ! ? , and the like)
js/groovy.js          wavy forms and borders, built by rule
fonts/                Archivo and Newsreader italic (SIL Open Font License), bundled so it works offline
js/combo.js           the Combination style (letters built on a 10 mm grid)
js/extras.js          punctuation, accents, tall and staggered letters, built from pieces
tools/                DXF and TypeBook extraction (Python); shapes_src.js + make_shapes.cjs for the shapes
tests/e2e.cjs         Playwright checks
```

## Credits

BlockFace was designed by Will Mower and is made by the Open Press Project. The piece outlines and the TypeBook letters are theirs, under CC BY-NC-SA 4.0: https://www.printables.com/model/554672-blockface-modular-stamp-kit. This app is for personal, non-commercial use under the same licence.
