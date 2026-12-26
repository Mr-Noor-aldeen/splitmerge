# Split a column, or join several into one

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

Two jobs that come up in the same week. A name, an address or a packed key sitting in one column when the next system wants them apart. And the reverse: three columns that have to become one field with the separator somebody else's import expects.

https://mr-noor-aldeen.github.io/splitmerge/

## Splitting

- Pick the column and the separator: comma, semicolon, spaces, pipe, tab, dash, slash, or any character you type.
- Runs of spaces count as one separator, so `Ana   Ruiz` gives two pieces and not four.
- Set a limit and everything past it stays together in the last column, so an address with commas in it does not get shredded.
- Keep the original column next to the new ones, or replace it. Keeping it is the default because that is the reversible choice.

## Joining

- Tick the columns to join, in the order they appear.
- Choose the separator, and whether empty values are skipped or kept as empty gaps.
- Name the new column.

## What it does not do

It does not guess which piece is a first name and which is a surname. `Ana Ruiz` and `Ruiz Ana` look identical to a splitter, and only you know which convention the file uses.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty checks: every separator, runs of spaces, the piece limit, keeping the original column, widening to the longest value, joining with and without empty values, and short rows.
