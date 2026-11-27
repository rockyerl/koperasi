# SIKO KSP: Sundawa Design Direction (`DESIGN.md`)

**Design Read:** Single-branch Cooperative Savings, Loans & Automated Accounting Operations Console for KSP officers, treasurers, and auditors, in the official **Sundawa Institutional Fintech** visual language.

**Liveliness Dials:** `ENERGY 2 / RHYTHM 2 / MOTION 1`

---

## 1. Brand Color System (3-Layer Token Architecture)

Active palette strictly capped at **2 core brand colors + neutral base + 1 deliberate accent** (`R-29`):

| Token                              | Hex       | Contrast Verified (`contrast-check.py`)  | Intentional Role (`R-31`)                                                                                                         |
| :--------------------------------- | :-------- | :--------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| `--color-sundawa-navy`             | `#0E1E30` | `10.13:1` with Gold, `16.8:1` with White | Anchors persistent navigation authority in Sidebar and Login shell without forcing dark mode onto dense financial tables.         |
| `--color-sundawa-navy-light`       | `#1D3451` | `12.4:1` with White                      | Marks elevated active/hover surface states inside the Sundawa Navy navigation shell.                                              |
| `--color-brand-600` (Sundawa Blue) | `#0056AA` | `7.21:1` with `#FFFFFF` (WCAG AAA)       | Primary interactive action color for main CTAs, active tabs, and form focus rings on light surfaces.                              |
| `--color-brand-700`                | `#004488` | `9.45:1` with `#FFFFFF` (WCAG AAA)       | Hover/pressed state for primary Sundawa Blue actions without shifting layout bounds.                                              |
| `--color-sundawa-gold`             | `#DBC977` | `10.13:1` on `#0E1E30` (WCAG AAA)        | **One deliberate accent**: Sidebar active route indicator bar, dark-surface `:focus-visible` ring, and Login card signature rule. |
| `--color-sundawa-bg`               | `#F3F6FA` | `14.07:1` with `#17263B` (WCAG AAA)      | Cool institutional workspace canvas separating white data cards cleanly without heavy shadows.                                    |
| `--color-sundawa-text`             | `#17263B` | `15.1:1` on `#FFFFFF` (WCAG AAA)         | High-legibility primary ink for tables, ledgers, and form inputs.                                                                 |
| `--color-sundawa-muted`            | `#4A5D75` | `6.74:1` on `#FFFFFF` (WCAG AA)          | Accessible secondary label and metadata color (replaces low-contrast light greys).                                                |
| `--color-sundawa-border`           | `#DFE6EF` | Structural                               | Hairline card and ledger row separator on light surfaces.                                                                         |

---

## 2. Explicit One-Line Design Rationales (`R-31`)

- **Why this color palette?** Uses the official Sundawa corporate identity (`#0E1E30` Navy, `#0056AA` Brand Blue, `#DBC977` Gold, `#F3F6FA` Ice) to replace generic AI indigo/purple defaults while exceeding WCAG 2.2 AA contrast.
- **Why light workspace + dark navigation rail?** Financial officers read dense Rupiah ledgers for hours where dark-on-light (`15.1:1`) minimizes halation, while the `#0E1E30` rail frames navigation hierarchy clearly.
- **Why Montserrat + Tabular Numerals?** Montserrat matches the Sundawa brand standard across `sundawa-web` and `sndw-people`, paired with `font-variant-numeric: tabular-nums` so Rupiah columns align vertically to the pixel.
- **Why `MOTION 1`?** Operational accounting tools prioritize immediate state confirmation (hover/active transitions <= 150ms) with zero looping pulses or scroll-jacking, respecting `prefers-reduced-motion`.
- **Why structured radii (`8px` inputs, `12px` cards/modals, `9999px` status badges)?** Differentiates editable controls from containers and status pills (`R-11`).
