# Accordee-style Nexora shell specification

## Overview

- **Target files:** `apps/web/src/components/layout/AppShell.tsx`, `GroupedSidebar.tsx`, `GlobalFilterBar.tsx`
- **Reference screenshots:** `docs/design-references/accordee-home-desktop-1440.png`, `accordee-home-tablet-768.png`, `accordee-home-mobile-390.png`
- **Interaction model:** click-driven navigation and collapse; responsive shell; scrollable main content

## Exact reference measurements

- Demo banner: `36px` high.
- Sidebar: `204px` expanded outer width, with a `196px` inner area after the two `4px` insets. Nexora uses a `64px` collapsed rail.
- Sidebar background: `#fafafa`.
- Toolbar: `44px` high.
- Control: `28px` high.
- Primary button: `30px` high.
- Dashboard frame radius: `8px`. The frame has an `8px` desktop inset on its top, bottom, and trailing edge.
- Border: `0.5px solid #0000001a`.
- Content body: `14px / 21px`, Inter.

## Structure

`AppShell` → demo banner → app frame → sidebar + main column → breadcrumb toolbar + filter toolbar + scrollable route outlet.

Sidebar structure: workspace identity → search → grouped navigation → pilot quota link. Nexora search narrows its navigation links.

## States

- Expanded sidebar: labels and counts visible.
- Collapsed sidebar: width `64px`, icons remain, labels and search text hidden.
- Mobile: sidebar absent from normal flow, menu button opens a modal drawer.
- Demo banner: visible by default; dismiss button removes it from the shell.

## Design principles

- Use neutral surfaces and one dark primary action.
- Use hairline borders instead of heavy shadows.
- Keep controls compact and text-led.
- Use rounded `8px` cards and `12px` panels consistently.
- Reserve semantic colors for data meaning, not navigation chrome.
- Keep content in a fixed shell with an independently scrolling main column.
