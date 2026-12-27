# Milestones

The original component runs from the mirrored browser bundles under `site/preview/assets/`. Browser locator `main h2:text-is("Milestones")`.

## Structure

- `header [flex items-center gap-2.5]`
- `div [no-scrollbar -mx-[18px] overflow-x-auto px-[18px] pb-3]`
- `footer [text-micro text-fg-2 mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3]`

## Behavior

Weeks and Months switch the timeline scale. See the [behavior notes](../BEHAVIORS.md).

## Computed styles

### Container 1

| Property | 1440 px | 768 px | 390 px |
| --- | --- | --- | --- |
| display | flex | flex | flex |
| position | relative | relative | relative |
| visibility | visible | visible | visible |
| width | 753px | 712px | 358px |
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
Milestones
Weeks
Months
Dec 8
Dec 15
Dec 22
Dec 29
Jan 5
Jan 12
Atlas Mobile App
72%
Beta release
Billing Revamp
45%
QA sign-off
Brand Refresh 2.0
88%
Final review
Staff Portal
34%
MVP launch
Analytics Hub
60%
Dashboards
Today
Done
Remaining
Milestone
Today
Next: Final review · Dec 23
```
