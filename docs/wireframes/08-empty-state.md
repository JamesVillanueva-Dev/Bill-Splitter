# 08 — Empty states

An empty bill teaches the user what to do next. A blank box is a dead end, and this app has several
distinct kinds of empty that deserve different copy.

## First run — nothing at all

```
┌──────────────────────────────────────┐
│ Bill Splitter            [☀/☾] [≡]   │
├──────────────────────────────────────┤
│ │ New bill                         │ │
│ Aug 6, 2026                          │
│                                      │
│ ┌ Mode ─────────────────────────────┐│
│ │ (•) Restaurant    ( ) General     ││
│ └───────────────────────────────────┘│
│                                      │
│         ┌─────────────┐              │
│         │   🧾  ✎     │              │  ← line icon, decorative
│         └─────────────┘              │
│                                      │
│      Split a bill, exactly.          │
│                                      │
│   1. Add everyone at the table       │
│   2. Type each line off the receipt  │
│   3. Tap who ordered what            │
│                                      │
│   Tax, tip and shared costs get      │
│   worked out to the penny.           │
│                                      │
│   ┌──────────────────────┐           │
│   │ Add a name…          │  [Add]    │  ← the actual first action, inline
│   └──────────────────────┘           │
│                                      │
│   Everything stays on this device.   │
│   No account, no internet needed.    │
│                                      │
├──────────────────────────────────────┤
│ Total           $0.00     [Split]    │  ← [Split] disabled
└──────────────────────────────────────┘
```

The first step's input is embedded in the empty state itself, so the user acts from where they are
reading rather than hunting for a control.

## People added, no items yet

```
│ ITEMS                           (0)  │
│ ┌───────────────────────────────────┐│
│ │   Nothing on the receipt yet.     ││
│ │                                   ││
│ │   Add each line as it's printed — ││
│ │   "3 × Taco  $4.50" is one item   ││
│ │   with quantity 3.                ││
│ │                                   ││
│ │   [ + Add the first item        ] ││
│ └───────────────────────────────────┘│
```

## Items added, no people

```
│ PEOPLE                          (0)  │
│ ┌───────────────────────────────────┐│
│ │   Who's splitting this bill?      ││
│ │   Add everyone at the table — you ││
│ │   can assign items to them next.  ││
│ │   ┌──────────────────────┐        ││
│ │   │ Add a name…          │ [Add]  ││
│ │   └──────────────────────┘        ││
│ └───────────────────────────────────┘│
```

The summary in this state shows the grand total but explains that it cannot be split yet:
"Add people to see who owes what." The entered items are never implied to be lost.

## No extra charges

```
│ ┌───────────────────────────────────┐│
│ │  Delivery fees, service charges,  ││
│ │  a shared bottle, or a coupon.    ││
│ │  [ + Global cost ] [ + Split N ]  ││
│ └───────────────────────────────────┘│
```

## No saved bills other than this one

```
┌ Bills ───────────────────────────────┐
│ • Tuesday ramen        Aug 6  $84.32 │
│                                      │
│   Bills you create are saved here    │
│   automatically.                     │
│                                      │
│ [ + New bill ]                       │
└──────────────────────────────────────┘
```

## Error states

**Import failed:**

```
┌──────────────────────────────────────┐
│ ⚠ Couldn't read that file            │
│   It isn't a bill exported by this   │
│   app, or it's damaged.              │
│   Your current bill hasn't changed.  │
│                     [ Try again ]  × │
└──────────────────────────────────────┘
```

**Corrupt saved data on boot:**

```
┌──────────────────────────────────────┐
│ ⚠ Saved bills couldn't be loaded     │
│   The stored data was unreadable, so │
│   we've started you with a fresh     │
│   bill rather than crashing.         │
│                                  ×   │
└──────────────────────────────────────┘
```

## On loading states

There are none, deliberately. The app has no network calls and no async work: computation is
synchronous and completes in well under a frame. A spinner would be theatre. The only genuinely
asynchronous action is reading an imported file, which shows a disabled button for the duration.

## A11y

- Empty-state illustrations are `aria-hidden="true"`; the heading and body text carry all the meaning.
- Each empty state contains the primary action as a real focusable control, so keyboard users reach
  it in the natural tab order rather than having to find it elsewhere.
- Error blocks are `role="alert"`; the boot-corruption notice is `role="status"` because it describes
  a recovery that has already happened rather than something needing action.
- The numbered steps are a real `<ol>`.
