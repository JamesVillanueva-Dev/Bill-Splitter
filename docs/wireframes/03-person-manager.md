# 03 — Person manager

Inline on the editor screen, never a separate page. Adding people is the first thing a user does and
must not cost a navigation.

## Default

```
┌ PEOPLE ─────────────────────────── (3) ┐
│                                        │
│  ●AL Alice  ×    ●BO Bob  ×            │
│  ●CA Carol  ×                          │
│                                        │
│  ┌──────────────────────────┐          │
│  │ Add a name…              │  [Add]   │  ← Enter submits, input keeps focus
│  └──────────────────────────┘          │
└────────────────────────────────────────┘
```

## Editing a name

```
│  ●AL │ Alice          │ ✓  ×           │  ← click the name to edit in place
│         Enter saves · Esc cancels      │
```

## Delete with undo (US-05, ADR-014)

```
┌────────────────────────────────────────┐
│  ●BO Bob  ×   ← tapped                 │
└────────────────────────────────────────┘
      ↓ removed immediately, no confirm
┌ Toast ─────────────────────────────────┐
│  Removed Bob            [ Undo ]     × │  ← 6s, then the record is dropped
└────────────────────────────────────────┘
```

Undo restores the person **and** every assignment they held: item assignee lists, per-item share
weights, per-item exact amounts, global-charge share maps, and split-charge participant lists. A
partial restore would be worse than no undo, because the user would believe the bill was back to
normal when it wasn't.

## Empty

```
┌ PEOPLE ─────────────────────────── (0) ┐
│                                        │
│   Who's splitting this bill?           │
│   Add everyone at the table — you can  │
│   assign items to them next.           │
│                                        │
│  ┌──────────────────────────┐          │
│  │ Add a name…              │  [Add]   │
│  └──────────────────────────┘          │
└────────────────────────────────────────┘
```

## Interactions

| Target | Action | Result |
|---|---|---|
| Name input | Enter or `[Add]` | Adds a person, assigns the next palette colour, clears input, retains focus |
| Name input | Empty / whitespace submit | No-op (US-04) |
| Person name | Click / Enter | Inline edit; Enter commits, Escape reverts |
| `×` | Click | Deletes immediately and shows the undo toast |
| Toast `[Undo]` | Click | Fully restores the person and all assignments |

## States

- **Empty (0 people)** — teaching empty state above.
- **Populated** — chips wrap onto multiple lines; the container never scrolls horizontally.
- **Editing** — exactly one name may be in edit mode at a time.
- **Duplicate names** — permitted. Two people really can both be called Chris. They get different
  colours and different ids, and the summary disambiguates by colour + position. Blocking duplicates
  would be a fake constraint that fails real tables.
- **Long / unicode names** — truncate visually with ellipsis, full text in `title`; emoji and
  combining characters are counted by code point when deriving initials.

## A11y

- The list is a `<ul>`; each person is an `<li>`.
- The delete button's accessible name includes the person: `aria-label="Remove Alice"` — not a bare
  "×", which is meaningless out of context.
- The toast is `role="status"` (polite), so it is announced without stealing focus. The Undo button
  is reachable by Tab while the toast is visible.
- Colour swatches are `aria-hidden`; the name beside them carries the identity (US-06).
- The add input is labelled "Add a person by name" even though the visible label is a placeholder —
  placeholders are not labels.
