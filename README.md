<p align="center">
  <img src="docs/assets/nexora-logo.png" alt="Nexora logo" width="420">
</p>

<h1 align="center">Nexora</h1>

<p align="center">
  <strong>See Beyond Your Market.</strong><br>
  AI-powered consumer and commerce intelligence for Indonesian brands.
</p>

<p align="center">
  <a href="https://github.com/AthallaAnanda/nexora/actions/workflows/foundation.yml"><img src="https://github.com/AthallaAnanda/nexora/actions/workflows/foundation.yml/badge.svg?branch=main" alt="Foundation CI status on main"></a>
  <a href="apps/web"><img src="https://img.shields.io/badge/React-19-149ECA" alt="React 19"></a>
  <a href="backend"><img src="https://img.shields.io/badge/Go-1.25.5-007D9C" alt="Go 1.25.5"></a>
  <a href="#run-the-prototype"><img src="https://img.shields.io/badge/Node.js-22-2E7D32" alt="Node.js 22"></a>
</p>

<p align="center">
  <a href="#run-the-prototype"><strong>Run the prototype</strong></a> ·
  <a href="#product-walkthrough">Product walkthrough</a> ·
  <a href="#workspace-administration">Workspace administration</a> ·
  <a href="#repository-guide">Repository guide</a>
</p>

![Nexora Overview showing priority signals, the buying intent queue, the opportunity pipeline, and signal share](docs/screenshots/overview.jpg)

## What Nexora does

Nexora helps product, marketing, and sales teams turn marketplace reviews and social conversations into decisions they can track and evaluate.

A brand team can spot a recurring buyer question, check whether it appears across independent sources, match it to a product variant sold in its stores, and decide whether to change a listing, test a bundle, or gather more evidence. Each test can have an owner, a success indicator, and a review date so the team can see what happened after the change.

## Run the prototype

The screenshots show the **Meridian Commerce** sample workspace in `nexora-prototype`. From the repository root, use Node.js 22 and npm to run the demo:

```bash
cd nexora-prototype
npm ci
npm run dev
```

Open [http://127.0.0.1:5175](http://127.0.0.1:5175). The prototype uses seeded data and runs without a backend or provider credentials. AI responses, integrations, and billing are simulated. Changes made in the demo reset on reload.

## Product walkthrough

Follow the sample VoltSync 65W power hub to see how a buyer question can lead to a listing test.

### 1. Triage the day in Overview and Inbox

Start in **Overview**. The attention cards flag opportunities, concentrated trends, and gaps in source coverage. Open **Inbox** from the sidebar or use **Open buying intent queue** to review questions like whether the 65W hub includes an EU plug. Open a conversation to read the buyer’s message, check the channel and suggested SKU, and record follow-up after replying on the source platform.

![Inbox showing buyer conversations, channel context, and follow-up controls](docs/screenshots/inbox.jpg)

### 2. Check whether the signal repeats

Open **Social Listening** to review mentions and the monitors that collect them. Use **Watchlist** to keep track of individual items that need a second look.

![Social Listening showing live mentions, buying intent, and source filters](docs/screenshots/social-listening.jpg)

<details>
<summary>Watchlist screenshot</summary>

![Social Listening Watchlist showing the items being tracked](docs/screenshots/watchlist.jpg)

</details>

In **Market Insights**, open **Compact 65W travel power adapters**. Compare the two time windows, including the number of unique mentions and the total volume behind each percentage. Use the evidence and concentration checks to judge whether the rise is broad enough to act on. The **Audience segments** tab shows which groups are associated with the needs being tracked.

![Market Insights showing market trends and their evidence status](docs/screenshots/market-insights.jpg)

![Trend detail comparing signal share and evidence for compact 65W travel adapters](docs/screenshots/trend-detail.jpg)

<details>
<summary>Audience segments screenshot</summary>

![Audience segments in Market Insights](docs/screenshots/audience-segments.jpg)

</details>

If you need a shorter readout, open **AI Analyst** and try **Summarize weekly signals** or **Check concentration**. Follow any referenced records back to their source screens before using the summary to make a decision.

![AI Analyst showing a weekly signal briefing with evidence and follow-up actions](docs/screenshots/ai-analyst.jpg)

### 3. Verify the product and listing

In **Products & Stores**, find **VoltSync USB-C Power Hub**, SKU `VS-HUB-65W-TRV`. Open its detail page and confirm the variant and store listing. This is where the team can check that a proposed compatibility claim applies to the exact product it plans to update.

![Products & Stores showing the product catalog and store information](docs/screenshots/products-and-stores.jpg)

![VoltSync USB-C Power Hub detail for the 65W Compact Travel Edition](docs/screenshots/product-detail.jpg)

### 4. Review the opportunity and log a test

Open **Opportunities** and select **Surface 65W dual-voltage specs in listing title**. Review the buyer need, supporting and opposing evidence, and confirmed SKU. The team can use this record to decide whether a clearer title is ready to test.

![Opportunities showing the pipeline of customer needs and proposed actions](docs/screenshots/opportunities.jpg)

![Opportunity detail showing the evidence and linked SKU for the 65W listing title change](docs/screenshots/opportunity-detail.jpg)

Select **Log decision**. Describe the exact title change, assign an owner, choose a primary indicator such as compatibility questions per week, and set execution and review dates. Select **Save Decision** to add the test to the demo workspace.

<details>
<summary>Log decision form screenshot</summary>

![Log Commercial Decision form with the linked opportunity, owner, indicator, and dates](docs/screenshots/log-decision.jpg)

</details>

### 5. Evaluate the outcome

Open **Decisions** to see active tests, items awaiting review, and completed evaluations. At review time, compare the chosen indicator with its baseline and check whether source coverage changed during the test. Record whether to **Continue**, **Modify**, or **Stop** the action.

![Decisions and Evaluations board with active tests, reviews, and completed evaluations](docs/screenshots/decisions.jpg)

## Workspace administration

**Integrations** shows the status of marketplace and social connections. It also has views for social references and CSV imports, where a team can check what feeds the workspace and investigate gaps.

![Integrations showing source connections and their status](docs/screenshots/integrations.jpg)

**Settings** covers members and invitations, workspace details, plan and invoice information, and readiness metrics.

![Settings showing workspace members and access controls](docs/screenshots/settings.jpg)

<details>
<summary>Billing and readiness metrics screenshots</summary>

![Billing settings showing the sample plan and invoices](docs/screenshots/billing.jpg)

![Readiness metrics showing the acquisition funnel and workspace guardrails](docs/screenshots/readiness-metrics.jpg)

</details>

## Repository guide

| Path | Contents |
| --- | --- |
| [apps/web](apps/web) | React application |
| [backend](backend/README.md) | Go API, background workers, and local setup instructions |
| [contracts/openapi/nexora.yaml](contracts/openapi/nexora.yaml) | HTTP API contract |
| [deploy](deploy) | Local service configuration |
| [docs/PRD-NEXORA.md](docs/PRD-NEXORA.md) | Product requirements |
| [docs/architecture.md](docs/architecture.md) | System architecture |
