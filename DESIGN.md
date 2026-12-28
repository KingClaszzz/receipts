# Design

The world is graded trading cards. A graded card lies in a clear slab, and the label on the slab says what the card is
and how many of it exist. It never says whose it is. That is the whole product, so every page is built from cards,
slabs, labels and passes, and nothing else decorates it.

## Colour

All colours are variables in `src/web/tokens.css`. `style.css` names none itself.

| Token | Value | Meaning |
| --- | --- | --- |
| `--mint` | `#8ff0c6` | The shop. Header, hero, bands |
| `--paper` | `#f3fbf7` | The page |
| `--ink` | `#06281d` | Card stock, type, dark bands |
| `--label` | `#fff27a` | The label on a slab. Only facts that were checked go on it |
| `--coral` | `#ff7a4d` | Gone, sold or refused. Never a button. As text it is `--coral-ink` |
| `--muted`, `--muted-on-ink` | | Small text on light and on ink. Both pass AA |

The `--side-*` tokens are the edges of things that have a thickness. The foil colours of the stones are in `gem.ts`,
because they are worked out for each facet from the light.

## Type

- **Anybody**, weight 900 at 75% width, for `h1`, `h2` and the numbers people should remember. Line height 1.04.
- **Sofia Sans** for everything else. Labels are the same face, in sentence case. No capitals with letter spacing, no
  monospace, no small line above a heading.
- Seven sizes, `--t-1` (14px) to `--t-7` (48 to 92px). Body is 18px, small text 16px.
- Both fonts are in the bundle. The page asks no font server for anything.

## Space

Nine steps, `--s-1` (4px) to `--s-9` (72 to 120px, between sections). Container 1360px. Radii 4, 10 and 20px. Headings and
their text sit on seven and five columns, aligned at the bottom.

The whitepaper is for reading, so it keeps to one column of about 70 characters with the contents beside it. Tables and
figures may be wider than the text. On a phone every table row becomes a block with its own labels. On paper the page
drops its colours, the 3D and the contents.

## Depth

Things on these pages have a thickness, and that is where the 3D comes from.

- One 3D piece on each page, and it shows the page's subject: the rack of slabs and the card taken apart on the landing
  page, the binder on `/cards`, the slab under a loupe on `/check`, the board of blocks on `/post`, the slab with a slip on `/groups`, the ring of
  passes on `/launch`, the stacks of cards on `/data`, one pass on `/testnet`, the bound book on `/paper`. The stacks are a chart, so they are
  drawn without perspective and their heights compare.
- Built with CSS transforms and SVG. No 3D library, no canvas.
- A slider is a keycap in a sunk track. It moves along the track and nowhere else.
- Three heights: `--sunk` for fields, `--low` for things that lie on the table, `--high` for things picked up.

## Motion

- Under the pointer a thing **rises** by 5 to 8 pixels and its shadow grows. It never tilts, spins or scales. A slab comes
  forward. A button is a keycap: it rises 2 pixels and goes down 3 when pressed.
- One light for the whole page follows the pointer, or the scroll on a phone, and the stones answer it.
- The rack settles once on load, and a slab closes when a card is sealed. Nothing else moves by itself.
- With reduced motion the light stays where it is and nothing animates. Hover effects are only for devices with a real
  pointer.

## Cards

Each claim has a stone of its own cut, so cards can be told apart without colour: emerald (Steady hands), brilliant
(Diamond hands), square (Graduate), sun (Early bird), three small ones (Hat trick), two halves (Doubler).

The label holds the claim, the season, the number of wallets it could be, and the name the maker typed. The number is the
largest thing on it, because it is what the reader has to judge. A practice card says "Practice card" on the label.

## Words

- Short sentences a trader would say. Say who can see what, and what is not proven.
- A number on a page comes from `public/lists/index.json` or from a contract, never typed by hand. The one exception is
  `/paper`: results of a test or a study are typed there, next to the command that prints them.
- Examples are marked as examples. No promises, no exclamation marks.
- Buttons say what happens: "Sign and seal", "Check the example".

## Before shipping a visual change

Look at it in a real browser at 1440 and 390 pixels wide, walk through it with the Tab key, and look again with reduced
motion on.
