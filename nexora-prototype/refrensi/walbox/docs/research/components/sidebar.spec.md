# Workspace sidebar

The original component runs from the mirrored browser bundles under `site/preview/assets/`. Browser locator `aside`.

## Structure

- `div [flex shrink-0 items-center justify-between border-b border-line-subtle pb-[15px]]`
- `nav [mt-4 mb-4 flex flex-1 flex-col gap-5]`
- `div [border-line-control flex flex-col gap-3 rounded-[14px] border p-3.5]`

## Behavior

Hash navigation, desktop collapse and mobile drawer. See the [behavior notes](../BEHAVIORS.md).

## Computed styles

### Container 1

| Property | 1440 px | 768 px | 390 px |
| --- | --- | --- | --- |
| display | flex | flex | flex |
| position | sticky | fixed | fixed |
| visibility | visible | hidden | hidden |
| width | 247px | 247px | 247px |
| maxWidth | none | none | none |
| padding | 20px 16px 16px | 20px 16px 16px | 20px 16px 16px |
| gap | normal | normal | normal |
| gridTemplateColumns | none | none | none |
| borderRadius | 0px | 0px | 0px |
| borderTop | 0px solid rgb(235, 235, 230) | 0px solid rgb(235, 235, 230) | 0px solid rgb(235, 235, 230) |
| boxShadow | none | none | none |
| backgroundColor | rgb(255, 255, 255) | rgb(255, 255, 255) | rgb(255, 255, 255) |
| color | rgb(20, 21, 26) | rgb(20, 21, 26) | rgb(20, 21, 26) |
| fontFamily | "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif | "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif | "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif |
| fontSize | 16px | 16px | 16px |
| fontWeight | 400 | 400 | 400 |
| lineHeight | 24px | 24px | 24px |
| overflowX | hidden | hidden | hidden |
| overflowY | auto | auto | auto |
| transitionDuration | 0.2s | 0.2s | 0.2s |

## Assets

The runtime renders the graphics inline.

## Visible text

```text
WORKSPACE
Overview
My tasks
9
Inbox
4
AI Assistant
PROJECTS
All projects
9
Board
Timeline
Calendar
TEAM
Members
Reports
Sprint 14
4 days left
62%
complete
3 blockers
30/48 pts
Open sprint board
```
