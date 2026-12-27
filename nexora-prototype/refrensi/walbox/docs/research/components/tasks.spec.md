# My tasks

The original component runs from the mirrored browser bundles under `site/preview/assets/`. Browser locator `main h2:text-is("My tasks")`.

## Structure

- `div [pb-2.5]`
- `ul [flex flex-col]`
- `button [text-small text-fg-2 hover:text-fg mt-2 flex items-center gap-2 self-start py-1 font-medium transition-colors]`

## Behavior

Task completion and task creation. See the [behavior notes](../BEHAVIORS.md).

## Computed styles

### Container 1

| Property | 1440 px | 768 px | 390 px |
| --- | --- | --- | --- |
| display | flex | flex | flex |
| position | relative | relative | relative |
| visibility | visible | visible | visible |
| width | 372px | 712px | 358px |
| maxWidth | none | none | none |
| padding | 16px 18px | 16px 18px | 16px 18px |
| gap | 16px | 16px | 16px |
| gridTemplateColumns | none | none | none |
| borderRadius | 14px | 14px | 14px |
| borderTop | 1px solid rgb(235, 235, 230) | 1px solid rgb(235, 235, 230) | 1px solid rgb(235, 235, 230) |
| boxShadow | none | none | none |
| backgroundColor | rgb(255, 255, 255) | rgb(255, 255, 255) | rgb(255, 255, 255) |
| color | rgb(20, 21, 26) | rgb(20, 21, 26) | rgb(20, 21, 26) |
| fontFamily | "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif | "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif | "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif |
| fontSize | 16px | 16px | 16px |
| fontWeight | 400 | 400 | 400 |
| lineHeight | 24px | 24px | 24px |
| overflowX | hidden | hidden | hidden |
| overflowY | hidden | hidden | hidden |
| transitionDuration | 0.2s | 0.2s | 0.2s |

Heading at 1440 px: `fontSize 14px`, `fontWeight 500`, `lineHeight 20px`, `letterSpacing normal`.

## Assets

The runtime renders the graphics inline.

## Visible text

```text
My tasks
9 open
Review onboarding copy
Onboarding Flow
Done
Finalize payment QA checklist
Billing Revamp
Today
Sync with design on icon set
Brand Refresh 2.0
Today
Write Sprint 15 goals
Atlas Mobile App
Tomorrow
Approve staff portal wireframes
Staff Portal
Dec 22
Add task
```
