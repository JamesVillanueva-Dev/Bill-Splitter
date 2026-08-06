# User Stories

Grouped by epic, each with Given/When/Then acceptance criteria and a priority.

- **P0** — must exist for the app to do its job. All P0 stories are implemented.
- **P1** — significantly improves the experience; implemented unless noted.
- **P2** — nice to have.

**Roles.** _Organiser_ — the person holding the receipt and driving the app. _Diner_ — someone at
the table who will be told what they owe. _Returning user_ — an organiser reopening a saved bill.

**Status legend.** ✅ implemented · ⚠️ implemented with a documented limitation · ❌ not built.

| | Epic | Count |
|---|---|---|
| | Bill setup | 3 |
| | People | 3 |
| | Items | 5 |
| | Charges | 3 |
| | Tip & tax | 4 |
| | Summary & sharing | 3 |
| | Persistence | 3 |
| | Accessibility | 4 |
| | **Total** | **28** |

---

## Epic: Bill setup

### US-01 — Start a bill immediately · P0 · ✅

> As an **organiser**, I want to start entering a bill the moment the app opens, so that I am not
> blocked by setup while the table waits.

- **Given** I open the app for the first time
- **When** the page finishes loading
- **Then** a bill already exists with a default name and today's date, focused and ready for input
- **And** no account, login, or network request is required at any point

### US-02 — Name and rename a bill · P1 · ✅

> As an **organiser**, I want to name a bill, so that I can tell "Tuesday ramen" from "Dave's
> birthday" in my saved list.

- **Given** a bill exists
- **When** I edit the name field in the header
- **Then** the new name is saved as I type and appears in the saved-bills list
- **And given** I clear the name entirely, **then** the list shows a readable fallback ("Untitled
  bill") rather than an empty row

### US-03 — Switch between restaurant and general mode · P0 · ✅

> As an **organiser**, I want to switch off the restaurant-specific panels, so that splitting a
> grocery run isn't cluttered with a tip control I'll never use.

- **Given** the bill is in `restaurant` mode
- **Then** the tip panel and the tax panel are both visible
- **When** I switch to `general` mode
- **Then** the tip panel is hidden and any tip already entered stops contributing to the totals
- **And** the tax panel remains available, because a grocery receipt still has tax
- **And when** I switch back to `restaurant`, my previously entered tip settings are restored, not
  reset

---

## Epic: People

### US-04 — Add people inline · P0 · ✅

> As an **organiser**, I want to add each person with one field and one key press, so that setting
> up the table takes seconds.

- **Given** the person manager is visible
- **When** I type a name and press Enter
- **Then** the person is added with the next unused colour from the palette
- **And** the input clears and keeps focus so I can immediately type the next name
- **And when** I submit an empty or whitespace-only name, **then** no person is created

### US-05 — Delete a person without corrupting the bill · P0 · ✅

> As an **organiser**, I want to remove someone who left, so that they stop appearing on the bill —
> without silently changing what everyone else owes in a way I can't see.

- **Given** a person is assigned to three items, holds shares in a global cost, and is selected in a
  split-between-N charge
- **When** I delete that person
- **Then** they are removed from every item's assignee list, every share map, and every charge's
  participant list
- **And** any item that had only them as an assignee becomes unassigned and is counted in the
  unassigned-items warning
- **And** a toast offers Undo, which restores the person *and* all of their assignments exactly

### US-06 — Tell people apart at a glance · P1 · ✅

> As an **organiser**, I want each person to have a distinct colour, so that I can scan a receipt
> row and see who's on it without reading every name.

- **Given** several people exist
- **Then** each has a distinct accent colour drawn from a fixed palette, reused round-robin only
  after the palette is exhausted
- **And** every place a colour appears, the person's initials or name appear with it
- **And** the colour meets 4.5:1 contrast against its background in both light and dark themes

---

## Epic: Items

### US-07 — Enter a line item with quantity · P0 · ✅

> As an **organiser**, I want to enter "3 × Taco @ $4.50", so that I don't have to multiply it in a
> calculator first.

- **Given** the item list is visible
- **When** I add an item with label "Taco", unit price `4.50`, and quantity `3`
- **Then** the row shows a line total of `$13.50`
- **And** the grand total increases by exactly `1350` cents
- **And when** I type `$12.50`, `12,50`, or `12.5`, **then** all parse to `1250` cents

### US-08 — Assign an item by tapping chips · P0 · ✅

> As an **organiser**, I want to tap a person's chip on the item row to assign it, so that I can get
> through a 15-line receipt quickly.

- **Given** an item row and three people
- **When** I tap Alice's chip
- **Then** Alice is assigned, the chip shows a selected state that is not colour-only, and the totals
  update immediately with no "calculate" button
- **When** I tap Alice's chip again
- **Then** she is unassigned
- **And** each chip is operable by keyboard and exposes its selected state via `aria-pressed`

### US-09 — Bulk-assign to the whole table · P1 · ✅

> As an **organiser**, I want a one-tap "everyone" shortcut, so that shared appetisers don't cost me
> five taps each.

- **Given** an item and four people
- **When** I use the "assign to everyone" action on that row
- **Then** all four are assigned in `even` mode
- **And when** everyone is already assigned, **then** the same control clears the assignment, so it
  is a reversible toggle rather than a dead end

### US-10 — Split one item unevenly · P0 · ✅

> As a **diner**, I want the pitcher split 2:1 because I drank most of it, so that I'm not
> subsidised by someone who had one glass.

- **Given** an item assigned to two people
- **When** I set its split mode to `shares` and enter 2 for me and 1 for them
- **Then** my share is twice theirs, with any leftover cent allocated by largest remainder
- **And when** I set the mode to `exact` and enter explicit amounts
- **Then** the row shows a live running remainder
- **And** while the remainder is non-zero the row is flagged as unbalanced and the app refuses to
  treat the item as settled

### US-11 — Never lose track of an unassigned item · P0 · ✅

> As an **organiser**, I want unassigned items called out loudly, so that I don't send everyone a
> total that quietly omits the $40 steak.

- **Given** at least one item has zero assignees
- **Then** a persistent warning banner shows the exact count ("2 items unassigned")
- **And** the banner has a jump link that moves focus to the first unassigned item
- **And** the unassigned amount is shown as its own line in the totals — never absorbed into the
  group and never dropped from the grand total
- **And when** every item is assigned, **then** the banner disappears

---

## Epic: Charges

### US-12 — Add a global cost with a chosen allocation · P0 · ✅

> As an **organiser**, I want to add a delivery fee split evenly, so that a cost nobody "ordered"
> still lands on the bill fairly.

- **Given** three people are on the bill
- **When** I add a `$7.00` charge allocated `even`
- **Then** each person is charged `234`, `233`, `233` cents — summing to exactly `700`
- **And** the same charge allocated `proportional` weights by each person's item subtotal
- **And** allocated `shares` weights by per-person integers I enter

### US-13 — Model a discount as a negative charge · P1 · ✅

> As an **organiser**, I want to enter a coupon as a negative amount, so that the group discount is
> shared out rather than mysteriously applied to one person.

- **Given** a bill with a positive subtotal
- **When** I add a charge of `-$10.00` allocated proportionally
- **Then** each person's total is reduced in proportion, and the shares still sum exactly to `-1000`
- **And when** a discount would drive any person's total below zero
- **Then** a clear validation message names the affected people, and the app displays the negative
  total honestly rather than clamping it silently to zero

### US-14 — Split a cost between N people, some untracked · P0 · ✅

> As an **organiser**, I want to split a $60 cake 4 ways when only 2 of the 4 are on the bill, so
> that the arithmetic stays honest about who else was there.

- **Given** two people on the bill and a `$60.00` charge with headcount 4
- **When** I select both people as participants
- **Then** each selected person owes `1500` cents
- **And** the remaining `3000` cents appear in an "Others" bucket in the summary
- **And** "Others" is displayed as its own card but never appears in the person manager or as an
  assignable item participant
- **And when** the headcount is lower than the number of selected people, **then** the headcount is
  treated as the number selected rather than silently dropping participants

---

## Epic: Tip & tax

### US-15 — Enter tax as a rate or as an amount · P0 · ✅

> As an **organiser**, I want to type the tax figure printed on the receipt, so that my total matches
> the paper in my hand exactly.

- **Given** a pre-tax subtotal of `$30.00`
- **When** I enter a tax rate of `8.75%`
- **Then** the tax amount field shows `$2.63` (2625 → 263 cents, half-up)
- **And when** I instead type `$2.63` into the amount field
- **Then** the rate field updates to the equivalent rate and the amount is used verbatim
- **And** editing either field always leaves the two consistent

### US-16 — Tip by preset, custom percentage, or flat amount · P0 · ✅

> As an **organiser**, I want 20% to be one tap, so that the most common action is the fastest one.

- **Given** the bill is in restaurant mode
- **Then** presets 15 / 18 / 20 / 25% are available as single taps
- **And** a custom percentage field and a flat-amount field are both available
- **And** selecting a preset visibly marks it as the active choice
- **And** switching from percentage to flat amount does not silently keep applying the percentage

### US-17 — Round the total up and let the tip absorb it · P1 · ✅

> As an **organiser**, I want to round the bill to the nearest $5, so that the number I hand over is
> a clean one.

- **Given** a computed grand total of `$63.40`
- **When** I use "round to nearest $5"
- **Then** the tip increases by `$1.60` and the grand total is exactly `$65.00`
- **And when** the total is already a multiple of the rounding target, **then** the tip is unchanged
- **And** the resulting tip is never negative — rounding only ever rounds up

### US-18 — Choose the tip basis and allocation · P1 · ✅

> As a **diner**, I want tip computed pre-tax and shared proportionally, so that I'm not tipping on
> tax and not covering someone else's steak.

- **Given** a bill with tax
- **Then** the default tip basis is the pre-tax subtotal, with a tooltip explaining why that is the
  fairer choice
- **And** a post-tax basis is available as an explicit alternative
- **And** the default tip allocation is proportional to each person's item subtotal, with an even
  option
- **And** a person with a `$0` item subtotal pays `$0` of proportionally-allocated tip and tax

---

## Epic: Summary & sharing

### US-19 — See exactly what each person owes and why · P0 · ✅

> As a **diner**, I want to see the breakdown behind my number, so that I trust it and stop doing the
> arithmetic myself.

- **Given** a computed bill
- **Then** the summary shows one card per person with their colour, initials, name, and total
- **And** expanding a card itemises every component: each item and their share of it, their tax
  share, their tip share, and each charge as its own line
- **And** the per-person totals plus "Others" plus unassigned sum to exactly the grand total, with
  the reconciliation stated on screen

### US-20 — Copy a summary into a group chat · P1 · ✅

> As an **organiser**, I want to paste the result into the group chat, so that I don't retype eight
> numbers.

- **Given** a computed bill
- **When** I use "Copy summary"
- **Then** a plain-text summary is written to the clipboard, with aligned per-person totals and the
  grand total
- **And** the button confirms the copy happened
- **And when** the clipboard API is unavailable or denied, **then** an error state is shown and the
  text is offered in a selectable field instead of failing silently

### US-21 — Export and import a bill · P1 · ✅

> As an **organiser**, I want to save a bill to a file and load it back, so that I can move it
> between devices without an account.

- **Given** a bill
- **When** I export JSON
- **Then** a downloaded file contains the full bill including a schema version
- **And when** I import that file, **then** the bill round-trips with identical computed totals
- **And when** I import a malformed or hostile file, **then** a readable error is shown and the
  current bill is left untouched

---

## Epic: Persistence

### US-22 — Keep my bill across a reload · P0 · ✅

> As an **organiser**, I want my bill to survive a page refresh, so that a dropped connection or an
> accidental back-swipe at the table doesn't lose the last ten minutes.

- **Given** a bill with people and items
- **When** I reload the page
- **Then** the bill, the selected bill, and my theme choice are restored from `localStorage`
- **And** no data leaves the device at any point

### US-23 — Manage several saved bills · P1 · ✅

> As a **returning user**, I want a list of my bills, so that last week's dinner and tonight's are
> not the same document.

- **Given** saved bills exist
- **Then** I can create, rename, duplicate, and delete them
- **And** duplicating produces fresh ids throughout so editing the copy never mutates the original
- **And** deleting the last remaining bill leaves a fresh empty bill rather than a broken empty state

### US-24 — Survive a schema change · P0 · ✅

> As a **returning user**, I want an app update not to destroy my saved bills, so that upgrading is
> never a data-loss event.

- **Given** `localStorage` holds a payload written by an older schema version
- **When** the app loads
- **Then** a migration brings it to the current version and missing fields are filled with defaults
- **And when** the payload is corrupt beyond repair, **then** the app starts clean instead of
  crashing on boot

---

## Epic: Accessibility

### US-25 — Operate the whole app by keyboard · P0 · ✅

> As a **keyboard user**, I want to complete a bill without a mouse, so that the app is usable at
> all.

- **Given** any screen
- **Then** every control is reachable by Tab in a logical order and operable by Enter/Space
- **And** focus is always visible
- **And** dialogs trap focus, close on Escape, and return focus to the control that opened them

### US-26 — Hear the totals update · P0 · ✅

> As a **screen reader user**, I want to know the total changed after I assign an item, so that I get
> the same feedback sighted users get from the number moving.

- **Given** a screen reader is running
- **When** a total changes
- **Then** the totals region announces the new value via `aria-live="polite"`
- **And** the announcement is not so chatty that it fires on every keystroke of a name field

### US-27 — Read the numbers in either theme · P1 · ✅

> As a **user with low vision**, I want sufficient contrast in both themes, so that I can read the
> amounts in a dim restaurant or a bright patio.

- **Given** either theme
- **Then** all text meets at least 4.5:1 contrast against its background
- **And** the theme follows `prefers-color-scheme` by default
- **And** a manual toggle overrides the system setting and persists across reloads

### US-28 — Use it one-handed on a phone · P0 · ✅

> As an **organiser at a table**, I want to use this on a phone in one hand, so that it's actually
> usable where bills get split.

- **Given** a 360px-wide viewport
- **Then** nothing scrolls horizontally
- **And** every interactive target is at least 44×44px
- **And** a sticky bottom bar keeps the running grand total visible while I scroll the receipt
- **And** motion is suppressed when `prefers-reduced-motion: reduce` is set
