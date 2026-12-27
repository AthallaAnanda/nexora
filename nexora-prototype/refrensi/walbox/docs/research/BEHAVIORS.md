# Walbox preview behavior

The reference is [Walbox Overview](https://walbox.teasted.com/preview/#overview). The overview sits inside a hash-routed React dashboard. Its visible features use the bundled demo data.

## Scroll and responsive layout

- At 1440px, the sidebar is a sticky full-height column. Its top remains at 0px during document scroll. The page heading and toolbar scroll with the main content. The collapse button changes the sidebar to a 72px icon rail and expands the content area. The expand button restores the navigation labels.
- At 768px and 390px, the sidebar uses a fixed drawer. The menu button opens it and choosing a sidebar destination closes it. The collapsed sidebar is visually hidden outside the viewport.
- At 390px, the page title and New project button can wrap in the header. The dashboard cards form a single column. The desktop search field is hidden at this width.
- Overview widgets start with skeletons and progressively render as their positions enter the viewport. After the widgets render, scrolling back to the top preserves the rendered content. The QA script scrolls through these widgets before capturing the full-page comparison.
- Insight cards live inside a horizontal scroller. The arrows change the current position counter, and the strip uses a smooth scroll animation without navigating the document to a hash. Insight links trigger the project, task, report, member, or timeline route.
- Hovering an inactive navigation item changes its text and background through the shared color transition. The sidebar's active link follows the hash route.

## Interaction model

| Surface | Trigger and result |
| --- | --- |
| Sidebar | Click a destination to navigate to its dashboard hash. Click Open sprint board to enter the board context. |
| Search | Focus the Search combobox and enter a query to show matching results. Escape dismisses the results. |
| Notifications | Click the notification button to open a dialog containing All, Mentions, and Assigned filters. Escape dismisses the dialog. |
| Account | Click the avatar to open a menu with profile, account, billing, keyboard shortcuts, theme, and help controls. Escape closes it. |
| New project | Click the page action to enter `#projects/new` and show the form over All projects. |
| My tasks | Click the task checkbox to toggle its completed state. Task titles navigate to their detail hashes. Add task enters the task creation flow. |
| AI briefing | Click a suggested prompt or use the composer to interact with the demo assistant. The voice control is labelled unavailable in the offline demo. |
| Portfolio health | Click a project row to navigate to its project hash. View all 12 projects links to `#projects`. |
| Milestones | Weeks and Months switch the displayed time scale. |
| Demo badge | The fixed Live demo link points to the original product's pricing page. |

The browser check captures both sites at 1440px, 768px, and 390px. It checks the desktop sidebar, task completion, insight carousel, notification dialog, account menu, search, and New project action, plus drawer navigation at tablet and mobile widths. It compares rendered content on 12 linked dashboard and detail routes.
