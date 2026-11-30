# Ledgerline: invoicing + bank/gateway reconciliation for small businesses · Business plan

**Verdict: Profitable**

- ✓ Each subscriber-month (Growth plan) earns $22.37 before fixed costs (89% contribution).
- ✓ Year 1 operating profit: $23,149.

| key number | |
| --- | ---: |
| Price | $25.00 a subscriber-month (Growth plan) |
| Profit margin at plan | 80% per subscriber-month (Growth plan) |
| Break-even | 32 subscriber-month (Growth plan)s a day |
| Year 1 operating profit | $23,149 |
| Startup spend | $1,950 |
| Cash needed before it pays for itself | $2,734 |
| Startup money earned back | month 6 |

## Summary

**What it is.** Ledgerline is a $25/month web app that creates GST/tax invoices and matches every incoming payment to them: website checkouts via gateway webhooks, bank transfers via uploaded statements or forwarded alert emails, and invoices raised by hand or by API. It is for small Indian and global service businesses (agencies, consultants, B2B SaaS, D2C) whose owners still tick off bank lines against invoices in a spreadsheet.

**Verdict: Profitable on paper.** Contribution is $22.37 per subscriber-month (89%), break-even is 32 subscribers, and year-1 operating profit is $23,149 if the ramp reaches 260 subscribers. These are projections built on estimates, not on real customers or quotes. Not financial, legal or tax advice.

**Panel and board.** Not run. Nobody, simulated or real, has said they would pay yet. That is the main gap.

**Biggest risk.** Distribution, not the product. The ramp from 8 to 260 users is assumed, and a 20% shortfall costs $6,300 of year-1 profit. The fix is to sell before scaling: CA and bookkeeper firms each manage dozens of small clients and feel the reconciliation pain directly.

**What the founder needs.** About $2,750 of cash (CFO). The first test: 20 conversations with Indian agencies that receive TDS-deducted NEFT payments, showing the live matcher on their own statement.

**This week.** Take one real bank statement from a friendly business, run it through the matcher on the landing page, and count how many lines it matched without help. If it is under 70%, fix the parser before marketing anything.

## The numbers

### CFO's note

- **The margin:** each $25 subscriber-month leaves $22.37 (89%) after its own costs. At 300 subscribers the business keeps 80% of revenue after fixed costs.
- **The line to watch:** the ramp. Volume -20% cuts year-1 profit from $23,149 to $16,827, more than a 10% price cut does ($19,616). Getting from 8 to 260 paying users in 12 months is the assumption that carries the plan.
- **Cash:** $2,734 before it pays for itself (startup $1,950 plus the first two losing months). Startup money is earned back in month 6.
- **What is not in here:** a founder salary. Fixed costs are $705/month; paying yourself ₹1 lakh/month (~$1,200) moves break-even from 32 to about 85 subscribers.
- **Three ways to improve the margin:** (1) annual billing at $250/yr cuts Stripe's fixed $0.30 from 12 charges to 1; (2) cut the $600 paid-acquisition line in favour of CA/bookkeeper referrals, which drops break-even to about 5 subscribers; (3) push Starter users ($12) up to Growth with the TDS/lump-sum matcher, which is the feature Starter lacks.
- Not financial, tax or legal advice. Have an accountant check entity structure, GST on your own subscription revenue and payroll before money moves.

Every number below comes from the input file. Nothing is looked up or guessed.

### One subscriber-month (Growth plan)

| line | per subscriber-month (Growth plan) |
| --- | ---: |
| Price | $25.00 |
| Infra per user (serverless + DB + storage) [estimate] | -$0.50 |
| Stripe billing fee 2.9% + $0.30 [published US rate] | -$1.03 |
| Transactional email via SES, ~2,000/mo at $0.10/1k [published] | -$0.20 |
| LLM parsing for messy PDF lines [estimate] | -$0.15 |
| Support time allowance [estimate] | -$0.75 |
| **Contribution** (what each subscriber-month (Growth plan) leaves to pay the fixed costs) | **$22.37** (89%) |

### The margin that matters

Fixed costs: $705 a month (Base hosting, DB, monitoring [estimate] $60, Domain, workspace email, tools [estimate] $45, Paid acquisition budget [estimate] $600).

- **Break-even: 32 subscriber-month (Growth plan)s a day.** Below that you lose money every month.
- **Profit margin at your plan** (300 a day): **80%** of every sale, after every cost.

### Year 1, month by month

| month | subscriber-month (Growth plan)s a day | revenue | profit | cumulative (after $1,950 startup) |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 8 | $200 | -$526 | -$2,476 |
| 2 | 20 | $500 | -$258 | -$2,734 |
| 3 | 35 | $875 | $78 | -$2,656 |
| 4 | 55 | $1,375 | $525 | -$2,130 |
| 5 | 75 | $1,875 | $973 | -$1,158 |
| 6 | 95 | $2,375 | $1,420 | $263 |
| 7 | 120 | $3,000 | $1,979 | $2,242 |
| 8 | 145 | $3,625 | $2,539 | $4,781 |
| 9 | 170 | $4,250 | $3,098 | $7,879 |
| 10 | 200 | $5,000 | $3,769 | $11,648 |
| 11 | 230 | $5,750 | $4,440 | $16,088 |
| 12 | 260 | $6,500 | $5,111 | $21,199 |

- **Year 1 operating profit: $23,149** on $35,325 of revenue.
- After the $1,950 startup spend: $21,199.
- Startup money earned back: month 6.
- Cash you need before it pays for itself: **$2,734**.

### What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 80% | 32 | $23,149 |
| Price -10% | 78% | 36 | $19,616 |
| Volume -20% | 78% | 32 | $16,827 |
| Unit costs +15% | 79% | 33 | $22,591 |

No red flags in these numbers. They are only as good as the inputs: check every cost against a real quote.

## Not done yet

- What the board said: run /founder-board
- The competition: run /founder-competitors
- The buyer panel: run /founder-consumer
- Pricing: run /founder-pricing
- The offer: run /founder-offer
- Marketing: run /founder-marketing
- Brand: run /founder-brand
- Operations: run /founder-ops
- Launch plan: run /founder-launch

_The panel is simulated buyers and the numbers are projections from your inputs. Confirm demand with real customers and costs with real quotes before you spend. Not financial, legal or tax advice._
