# Sprint 14

The original component runs from the mirrored browser bundles under `site/preview/assets/`. Browser locator `main h2:text-is("Sprint 14")`.

## Structure

- `header [flex items-center gap-2.5]`
- `p [flex items-baseline gap-2]`
- `div [flex min-h-[150px] flex-1 flex-col gap-1.5]`
- `dl [border-line-subtle grid grid-cols-3 border-t pt-3]`

## Behavior

The card summarizes sprint progress and point totals. See the [behavior notes](../BEHAVIORS.md).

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

The runtime renders the graphics inline.

## Visible text

```text
Sprint 14
4 days left
62%
30 of 48 points
M
T
W
T
F
M
T
W
T
F
Actual
Ideal
Done
30 pts
In progress
11 pts
To do
7 pts
```
