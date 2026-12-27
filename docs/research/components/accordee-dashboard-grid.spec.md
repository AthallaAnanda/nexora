# Accordee-style dashboard card specification

## Overview

- **Target file:** `apps/web/src/features/overview/`
- **Reference:** `docs/design-references/accordee-home-desktop-1440.png`
- **Interaction model:** click-driven tabs/range controls and hoverable cards

## Card style

- Card background: `#ffffff`.
- Border: `0.5px solid #0000001a`.
- Radius: `8px`.
- Padding: `12px 16px`.
- Default shadow: none.
- Metric label: `13px / 20px`, muted text.
- Metric value: `24px`, primary text.
- Body text: `14px / 21px`.
- Grid gap: `16px`.

## States

- Default: white card with hairline border.
- Hover: border becomes more visible (`border-textMuted/40` in the reference).
- Active chart range: panel background `#f4f4f5`, primary text.
- Inactive chart range: transparent background, muted text.

## Responsive behavior

- Desktop: dashboard grid expands into multiple columns.
- Tablet: shell remains desktop-like with reduced available content width.
- Mobile: content uses `16px` page padding and cards flow in a compact two-column grid where the card content permits it; dense chart cards may span the available width.
