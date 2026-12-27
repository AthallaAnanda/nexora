# Accordee reference behavior bible

Source: `https://demo.accordee.app/home`, inspected at 1440×900, 768×900, and 390×844.

## Global interaction model

- The application is a desktop-first SPA with a fixed-height shell and independently scrollable content.
- At widths `>= 768px`, the sidebar is visible and the content frame occupies the remaining width.
- Below `768px`, the sidebar is hidden and replaced by an `Open menu` button in the toolbar.
- The page uses a 36px promotional/demo banner above the app frame. The banner can be dismissed.
- The sidebar collapse button changes the sidebar from `196px` to `64px` and fades/truncates labels. The transition is `0.3s` with `cubic-bezier(.16, 1, .3, 1)`.
- Scrollbars are visually hidden while the content area remains scrollable.
- Interactive controls generally transition background, border, and text color over `0.15s–0.3s`.

## Shell tokens observed

- Body font: `inter, "inter Fallback", ui-sans-serif, system-ui, sans-serif`.
- Body size: `14px`; line-height: `21px`; text color `#09090b`; app background `#ffffff`.
- Sidebar background: `#fafafa`; active navigation background: `#f0f0f1`.
- Panel background: `#f4f4f5`; card background: `#ffffff`.
- Border: `#0000001a`, rendered as `0.5px`.
- Primary/action color: `#09090b`; primary foreground: `#ffffff`.
- Secondary text: `#52525b`; muted text: `#71717a`; subtle text: `#3f3f46`.
- Controls: `28px`; primary buttons: `30px`; toolbar: `44px`; tab bar: `48px`.
- Card radius: `8px`; panel radius: `12px`; popover radius: `10px`; chip radius: `4px`.
- Motion: fast `.15s`, base `.2s`, enter `.24s`, panel `.3s`; easing `cubic-bezier(.16, 1, .3, 1)`.

## Dashboard behaviors

- Dashboard tabs (`Overview`, `Revenue`, `Renewals`, `Pipeline`, `Support`, `Relationships`) are click-driven and keep the same toolbar/card shell.
- `Edit Cards` opens a card customization flow; `Add Card` opens the available dashboard cards.
- Metric cards are links. Hover changes the border from `#0000001a` toward muted text color.
- Chart range controls (`3M`, `6M`, `12M`) are click-driven. The active range uses panel background and primary text.
- The dashboard grid is responsive: two columns on the inspected mobile viewport, with `16px` gap and `16px` page padding. On desktop it expands to multiple columns.
- A decorative top gradient appears on the dashboard content area and does not capture pointer events.

## Responsive notes

- Desktop: sidebar `196px`, content shell with a `0.5px` border and `8px` corner radius.
- Collapsed desktop: sidebar `64px`; icon-only controls remain available.
- Tablet: desktop-style shell remains, with reduced content width.
- Mobile: sidebar is removed from flow, a menu button appears, cards stack/flow within `16px` page padding, and content remains vertically scrollable.
