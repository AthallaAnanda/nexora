# Portfolio health

The original component runs from the mirrored browser bundles under `site/preview/assets/`. Browser locator `main h2:text-is("Portfolio health")`.

## Structure

- `header [flex items-center gap-2.5]`
- `div [flex items-end gap-3]`
- `div [flex h-2.5 gap-[3px]]`
- `ul [text-caption text-fg-2 flex gap-4]`
- `div`
- `a [border-line-subtle text-small group mt-auto flex items-center border-t pt-2.5 font-medium]`

## Behavior

Project links open demo project views. See the [behavior notes](../BEHAVIORS.md).

## Computed styles

### Container 1

| Property | 1440 px | 768 px | 390 px |
| --- | --- | --- | --- |
| display | flex | flex | flex |
| position | relative | relative | relative |
| visibility | visible | visible | visible |
| width | 562.5px | 350px | 358px |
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

- `siteimage/png;base64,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`
- `site/preview/assets/jessica-Djb-apz1.png`
- `site/preview/assets/dylan-e68wPIgn.png`

## Visible text

```text
Portfolio health
12 projects
7
of 12 projects on track
+2 vs last week
On track · 7
At risk · 3
Off track · 2
Needs attention
Due
Billing Revamp
Brian · owner
At risk
Dec 27
Brand Refresh 2.0
Jessica · owner
At risk
Dec 22
Staff Portal
Dylan · owner
Off track
Jan 16
View all 12 projects
```
