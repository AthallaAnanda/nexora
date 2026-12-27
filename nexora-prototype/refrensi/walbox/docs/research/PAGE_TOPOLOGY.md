# Walbox Overview

The application entry point is `/preview/#overview`. A sticky sidebar occupies 247 px at the reference desktop width. The main column fills the remaining width and centers its workspace at a maximum width of 1240 px. Below 1024 px the sidebar becomes an off-canvas drawer. The main column uses 28 px horizontal padding from 640 px upward and 16 px below it.

| Order | Region | Placement and interaction |
| --- | --- | --- |
| Persistent | Workspace sidebar | Sticky on desktop, fixed drawer on tablet and mobile. Hash links open the original demo views. |
| 1 | Toolbar and Overview heading | Layout flow. Search, notifications, account menu, and New project use click and keyboard interactions. |
| 2 | Attention and AI panel | First card in the top row. The insight strip scrolls horizontally and responds to arrow buttons. AI controls use the demo's preset prompts and responses. |
| 3 | My tasks | Second card in the top row. Task completion and Add task respond to clicks. |
| 4 | Portfolio health | First card in the middle row. Project links lead to the demo's project views. |
| 5 | Sprint 14 | Second card in the middle row. The chart and totals summarize the demo sprint. |
| 6 | Milestones | First card in the bottom row. Weeks and Months switch the timeline scale. |
| 7 | Team activity | Second card in the bottom row. A heatmap summarizes activity by team member and day. |

The top and bottom rows use one column below 1280 px. At 1280 px and above, they use a flexible first column and a 372 px second column. Portfolio health and Sprint 14 share a row from 768 px upward. All overview cards stack at 390 px. Popovers and dialogs are managed by the application's browser runtime.

The local site serves the upstream HTML, stylesheet, and JavaScript directly. The [component references](components/) record the browser-rendered structure of the Overview. Full-page reference images are available for [desktop](../design-references/upstream-overview-1440.png), [tablet](../design-references/upstream-overview-768.png), and [mobile](../design-references/upstream-overview-390.png).
