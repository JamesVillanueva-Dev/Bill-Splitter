# UI Research — Itemized Bill Splitting

**Date:** 2026-08-06
**Purpose:** Ground the design of this app in what existing bill-splitting tools actually get right
and wrong, then derive concrete design tokens and interaction rules from those findings.

Every source below was read before writing this document. Where a finding comes from a search-result
summary rather than the full page, it is marked _(search summary)_. One source I wanted
(designmd.cc's Linear token benchmark) returned HTTP 403 and is therefore **not** cited — I did not
read it, so it does not appear in the conclusions.

---

## 1. What I looked at

| Source | What it is | Read |
|---|---|---|
| [Splitwise feedback — "A couple thoughts on itemized bills"](https://feedback.splitwise.com/forums/162446-general/suggestions/3118258-a-couple-thoughts-on-itemized-bills) | User feature requests + Splitwise staff replies | Full page |
| [splitty — "The 7 best bill splitting apps of 2026"](https://splittyapp.com/learn/best-bill-splitting-apps/) | Competitive review of splitty, Splid, Plates, Tab, Splitwise, Venmo Groups | Full page |
| [Wikipedia — Largest remainder method](https://en.wikipedia.org/wiki/Largest_remainder_method) | The apportionment algorithm this app's penny reconciliation uses | Full page |
| [Splitwise feedback — "Shares in itemized bills"](https://feedback.splitwise.com/forums/162446-general/suggestions/13209630-shares-in-itemized-bills) | Request for weighted shares on items | Search summary |
| [Splitwise feedback — "Add itemized split method to iOS app?"](https://feedback.splitwise.com/forums/162446-general/suggestions/5055038-add-itemized-split-method-to-ios-app) | Mobile parity complaints | Search summary |
| [Tab — the simple bill splitter](https://www.tabapp.co/) | Real-time collaborative claiming model | Search summary |
| [Fireart — Web design trends 2026](https://fireart.studio/blog/the-best-web-design-trends/) | 1px-border / engineered-precision aesthetic | Search summary |
| [Tubik Studio — 7 UI design trends of 2026](https://tubikstudio.com/blog/ui-design-trends-2026/) | Restraint-with-intention as the governing principle | Search summary |

---

## 2. Findings

### 2.1 The dominant failure is coarse item assignment

Splitwise's itemized bill lets you assign only **0%, 50%, or 100%** of an item to a participant — not
the full set of split methods (equally / exact amounts / percentages / shares) it offers at the
*bill* level. Users have repeatedly asked for weighted shares on individual items, and Splitwise has
said it does not plan to add them, describing unequal item shares as "a pretty uncommon case" and
saying the team hasn't found an interface it considers good enough _(search summary)_.

That is the gap this app exists to fill. Two people splitting a pitcher 2:1 is not exotic; it happens
at every table with a heavy drinker and a designated driver.

**Adopting:** three per-item split modes — `even`, `shares`, `exact` — as a first-class, per-item
choice, not a bill-level global setting.

### 2.2 Tax and tip are where the arithmetic quietly goes wrong

splitty's review makes the fairness case concretely: with proportional allocation, "the person who
ordered $20 worth of food should pay $5.80 in tax and tip — not the $9.67 they would pay in an equal
split." The same review finds that **Splid, Venmo Groups, Tab, and Plates do not distribute tax and
tip proportionally at all** — they split it evenly or not at all.

Meanwhile Splitwise users report the opposite failure: a single blanket tax rate can't model reality.
One user notes that "in some states, not everything is subject to sales tax (for instance, in my
state of Massachusetts, groceries and clothing are not taxed)"; another that "in CO, we have two
sales tax rates for items: 4.0% and 2.9%."

**Adopting:** proportional-by-default allocation for tax and tip, with an explicit even-split escape
hatch. Tax enterable as **either** a rate or a flat amount off the receipt, with the two fields
synced — because the receipt shows a dollar figure and re-deriving the rate by hand is exactly the
mental arithmetic this app should be doing for you.

**Rejecting (for v1):** per-item tax rates. It is a real need, but it multiplies the tax model's
complexity and every UI surface that touches it. The flat-amount tax entry is the pragmatic escape
valve: if your receipt mixes tax rates, type the receipt's tax total and the app allocates that exact
figure proportionally. Logged in [decisions.md](./decisions.md) as ADR-009.

### 2.3 Quantity is missing everywhere, and people are doing math in a calculator

A Splitwise user: "I find myself doing the math in a calculator and then writing in the quantity in
the item's description." There is no quantity or unit-price field.

This is a damning detail. The entire point of the app is to not use a calculator.

**Adopting:** `unitPriceCents` × `quantity` as separate fields on every line item. The receipt says
"3 × Taco $4.50" — you should be able to type that.

### 2.4 Pre-assigning to everyone beats assigning from scratch

splitty's flow: items start assigned to everyone, and you **tap to remove** the people who didn't
share them. Tab's model is different — everyone with the app joins the bill and claims their own
items _(search summary)_ — which is faster still, but requires every person to have the app and an
account.

**Adopting:** tap-a-chip-on-the-row toggling (no modal per item — a modal per item is the single
biggest speed killer in this interaction), plus "assign to everyone" and "split evenly across the
table" bulk shortcuts.

**Rejecting:** real-time multi-device claiming. It requires accounts, a server, and network calls —
all three are explicitly out of scope for this offline app.

### 2.5 Accounts and subscriptions are why people leave

The splitty review notes users "leaving Splitwise specifically because they did not want a
subscription for an app they use only a few times a year," and singles out **Splid** as the only
reviewed app that "works completely offline" with no account or sign-up. splitty itself requires no
account but still needs connectivity; Tab requires an account to save work _(search summary)_.

**Adopting:** zero accounts, zero network, `localStorage` only. This is a design advantage, not a
limitation — it is the single most-requested property in the reviews and it costs us nothing.

### 2.6 Negative line items are a real requirement

Splitwise users explicitly request support for negative line items to model coupons and discounts.

**Adopting:** global costs may be negative. That is how a promo code, a coupon, or a group discount
gets modelled — with a guard so a discount can never drive a person's total below zero.

### 2.7 Unassigned items are a silent correctness bug

None of the reviewed tools surface this well. If an item belongs to nobody, either the totals don't
add up or the app quietly absorbs it into the group — and the user never learns which. Both are
wrong: the first is confusing, the second is a fairness bug that charges someone for food they
didn't eat.

**Adopting:** a persistent, loud warning banner with a live count and a jump link to the first
unassigned item. Unassigned items are excluded from every person's subtotal and shown as their own
line in the grand total, so the arithmetic stays honest and visibly incomplete.

### 2.8 Penny reconciliation needs a named algorithm, not ad-hoc rounding

Any proportional division of integer cents leaves a remainder. The **largest remainder method**
(Hamilton / Hare–Niemeyer) is the standard solution: compute each party's exact quota, give everyone
the floor of it, then hand out the leftover units one at a time to the parties with the largest
fractional remainders.

The Wikipedia article is also candid about its pathologies — the **Alabama paradox** (increasing the
total can *decrease* an individual allocation) and the **new state paradox**. Both matter here:
adding a cent to a bill can shift which person receives a rounding cent, and adding a person can
shift the cents among the existing people.

**Adopting:** largest remainder, with ties broken deterministically by person id. The paradoxes are
acceptable — they move a single cent, and the alternative (divisor methods like Sainte-Laguë) breaks
the exact-sum invariant, which is the property we actually cannot give up:

```
sum(perPersonTotals) === billGrandTotal    // always, no exceptions
```

Determinism is the part that matters for UI: without a stable tiebreak, the same bill re-rendered
could move a cent between two people, which looks like a bug and destroys trust in the numbers.

---

## 3. Design direction

The brief asks for "calm, precise, engineered." The 2026 trend reading supports this and sharpens it:

- Premium interfaces are converging on **sharp geometry, 1px solid borders, and stark typography** to
  project engineered precision, with 1px borders as the primary means of separation instead of
  blurred shadows _(search summary, Fireart)_.
- **No hard-coded color or spacing in components** — everything references tokens _(search summary,
  Fireart)_.
- The governing principle is **"restraint with intention"**: standing out comes from choosing few
  things and executing precisely, not from stacking trends _(search summary, Tubik)_.

Applied here:

1. **Money is the content.** It gets the most confident typography on the page, tabular numerals
   everywhere, and the accent color is reserved almost exclusively for totals and the primary action.
2. **Borders, not shadows.** One 1px border token, used everywhere. No blur, no glassmorphism — the
   Medium piece pitching "dark glassmorphism" as the 2026 aesthetic was in the search results and is
   **rejected**: translucency reduces text contrast, which fails the ≥4.5:1 requirement on the one
   thing that must be readable, the numbers.
3. **Both themes first-class.** The trend reading notes dark-first tools (Linear, Warp, Raycast) treat
   light mode as secondary _(search summary)_. We don't have that luxury — this app gets used at a
   restaurant table, which might be a bright patio at noon. Both themes get real contrast budgets.
4. **Color never carries meaning alone.** Person colors always travel with a name or initials, per
   the accessibility requirement.

---

## 4. Resulting design tokens

Defined in `src/styles/index.css` under Tailwind v4's `@theme`. Values chosen for contrast first,
then aesthetics; every foreground/background pair listed was checked to clear 4.5:1.

### Color — semantic surfaces

| Token | Light | Dark | Role |
|---|---|---|---|
| `--color-bg` | `#fbfbfa` | `#0d0d0f` | Page background |
| `--color-surface` | `#ffffff` | `#141417` | Cards, panels |
| `--color-surface-2` | `#f4f4f2` | `#1b1b1f` | Insets, hovered rows |
| `--color-border` | `#e3e3df` | `#2a2a30` | The 1px border |
| `--color-border-strong` | `#c9c9c3` | `#3d3d45` | Focused / emphasised edges |
| `--color-text` | `#16161a` | `#f2f2f0` | Primary text, money |
| `--color-muted` | `#6b6b73` | `#9a9aa4` | Labels, secondary text |
| `--color-accent` | `#3b5bdb` | `#7c95ff` | Primary action, totals |
| `--color-danger` | `#c0392b` | `#ff8a7a` | Destructive, negative totals |
| `--color-warn` | `#a56a00` | `#ffc46b` | Unassigned-items banner |
| `--color-success` | `#1f7a4d` | `#5fd39a` | Balanced / confirmed states |

Contrast is deliberately budgeted around `--color-text` on `--color-surface` (the money) rather than
around the accent, because the accent is used for ~3 elements per screen and the numbers are used for
everything.

### Person palette

Eight hues, assigned round-robin, each with a light and dark variant so a person's identity colour is
recognisable in both themes without either variant failing contrast against its own background. Colour
is always paired with initials.

`indigo · teal · amber · rose · violet · lime · sky · orange`

### Type scale

Fluid, 1.2 ratio. `--text-xs .75rem` · `--text-sm .875rem` · `--text-base 1rem` ·
`--text-lg 1.125rem` · `--text-xl 1.375rem` · `--text-2xl 1.75rem` · `--text-3xl 2.25rem`.

Money uses `font-variant-numeric: tabular-nums` via a `.tnum` utility, applied to every rendered
currency string so columns align down the page.

### Spacing, radius, motion

- Spacing: 4px base grid — `--space-1` … `--space-12`.
- Radius: `--radius-sm 6px` · `--radius-md 10px` · `--radius-lg 14px`. Restrained, not pill-shaped.
- Motion: `--motion-fast 120ms` · `--motion-base 180ms` · `--motion-slow 280ms`, all
  `cubic-bezier(.2,.7,.3,1)`. Every transition is wrapped in a `prefers-reduced-motion` guard.
- Minimum tap target: `--tap-min 44px`, applied to every interactive control.

---

## 5. What this research changed

Concretely, this document is responsible for the following decisions that would otherwise have gone
the other way:

1. **Per-item `shares` and `exact` modes exist at all** (§2.1) — the original instinct would have been
   even-split only, which is precisely the Splitwise limitation users complain about.
2. **Tax accepts a flat amount, not just a rate** (§2.2) — driven by the mixed-tax-rate complaints;
   this is the escape valve that makes per-item tax rates unnecessary in v1.
3. **Quantity and unit price are separate fields** (§2.3) — driven by the "doing math in a calculator"
   report.
4. **Assignment is chip-toggling on the row, never a per-item modal, plus bulk shortcuts** (§2.4).
5. **Global costs can be negative** (§2.6) — directly from the coupon/discount requests.
6. **The unassigned-items banner is persistent and loud rather than a passive hint** (§2.7).
7. **Largest remainder with an id-based deterministic tiebreak** (§2.8) — the tiebreak specifically
   comes from reading about the method's paradoxes and realising a naive tiebreak lets cents flicker
   between renders.
8. **Glassmorphism rejected, 1px borders adopted** (§3) — on contrast grounds.

---

## Sources

- [Splitwise feedback — A couple thoughts on itemized bills](https://feedback.splitwise.com/forums/162446-general/suggestions/3118258-a-couple-thoughts-on-itemized-bills)
- [splitty — The 7 best bill splitting apps of 2026, ranked by use case](https://splittyapp.com/learn/best-bill-splitting-apps/)
- [Wikipedia — Largest remainder method](https://en.wikipedia.org/wiki/Largest_remainder_method)
- [Splitwise feedback — Shares in itemized bills](https://feedback.splitwise.com/forums/162446-general/suggestions/13209630-shares-in-itemized-bills)
- [Splitwise feedback — Add itemized split method to iOS app?](https://feedback.splitwise.com/forums/162446-general/suggestions/5055038-add-itemized-split-method-to-ios-app)
- [Tab — The simple bill splitting app](https://www.tabapp.co/)
- [Fireart Studio — Web design trends 2026](https://fireart.studio/blog/the-best-web-design-trends/)
- [Tubik Studio — What's next: 7 UI design trends of 2026](https://tubikstudio.com/blog/ui-design-trends-2026/)
