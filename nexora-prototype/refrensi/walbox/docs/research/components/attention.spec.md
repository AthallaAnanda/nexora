# Attention and AI panel

The original component runs from the mirrored browser bundles under `site/preview/assets/`. Browser locator `main h2:text-is("4 things need your attention")`.

## Structure

- `div [brief-glow absolute inset-0 -z-10 pointer-events-none]`
- `div [flex items-center gap-3]`
- `div [insight-rail relative]`
- `div [flex flex-col gap-3]`

## Behavior

Horizontal insight carousel, prompt suggestions, and demo AI replies. See the [behavior notes](../BEHAVIORS.md).

## Computed styles

### Container 1

| Property | 1440 px | 768 px | 390 px |
| --- | --- | --- | --- |
| display | flex | flex | flex |
| position | relative | relative | relative |
| visibility | visible | visible | visible |
| width | 753px | 712px | 358px |
| maxWidth | none | none | none |
| padding | 22px 18px | 22px 18px | 22px 18px |
| gap | 20px | 20px | 20px |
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

Heading at 1440 px: `fontSize 17px`, `fontWeight 500`, `lineHeight 28px`, `letterSpacing -0.17px`.

## Assets

The runtime renders the graphics inline.

## Visible text

```text
4 things need your attention
Updated 8:30 AM
1 / 5
Done
Atlas QA passed all 24 checks
Ready for beta on Dec 26
Open report
Risk
Billing Revamp may slip 4 days
2 QA blockers are still open
Fix blockers
Capacity
Brian is booked at 120% this week
Move 3 tasks to Sarah
Reassign
Reviews
3 design reviews are waiting on you
Oldest one is 2 days old
Review now
Ahead
Atlas Mobile is 2 days ahead
Beta could ship Dec 26
Update timeline
Try
Summarize this week
What's blocking Billing?
Draft my standup
Ask walbox AI
Summarize
Plan sprint
```
