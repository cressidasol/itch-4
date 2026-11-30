# Unit economics: Ledgerline: invoicing + bank/gateway reconciliation for small businesses

## CFO's note

- **The margin:** each $25 subscriber-month leaves $22.37 (89%) after its own costs. At 300 subscribers the business keeps 80% of revenue after fixed costs.
- **The line to watch:** the ramp. Volume -20% cuts year-1 profit from $23,149 to $16,827, more than a 10% price cut does ($19,616). Getting from 8 to 260 paying users in 12 months is the assumption that carries the plan.
- **Cash:** $2,734 before it pays for itself (startup $1,950 plus the first two losing months). Startup money is earned back in month 6.
- **What is not in here:** a founder salary. Fixed costs are $705/month; paying yourself ₹1 lakh/month (~$1,200) moves break-even from 32 to about 85 subscribers.
- **Three ways to improve the margin:** (1) annual billing at $250/yr cuts Stripe's fixed $0.30 from 12 charges to 1; (2) cut the $600 paid-acquisition line in favour of CA/bookkeeper referrals, which drops break-even to about 5 subscribers; (3) push Starter users ($12) up to Growth with the TDS/lump-sum matcher, which is the feature Starter lacks.
- Not financial, tax or legal advice. Have an accountant check entity structure, GST on your own subscription revenue and payroll before money moves.

Every number below comes from the input file. Nothing is looked up or guessed.

## One subscriber-month (Growth plan)

| line | per subscriber-month (Growth plan) |
| --- | ---: |
| Price | $25.00 |
| Infra per user (serverless + DB + storage) [estimate] | -$0.50 |
| Stripe billing fee 2.9% + $0.30 [published US rate] | -$1.03 |
| Transactional email via SES, ~2,000/mo at $0.10/1k [published] | -$0.20 |
| LLM parsing for messy PDF lines [estimate] | -$0.15 |
| Support time allowance [estimate] | -$0.75 |
| **Contribution** (what each subscriber-month (Growth plan) leaves to pay the fixed costs) | **$22.37** (89%) |

## The margin that matters

Fixed costs: $705 a month (Base hosting, DB, monitoring [estimate] $60, Domain, workspace email, tools [estimate] $45, Paid acquisition budget [estimate] $600).

- **Break-even: 32 subscriber-month (Growth plan)s a day.** Below that you lose money every month.
- **Profit margin at your plan** (300 a day): **80%** of every sale, after every cost.

## Year 1, month by month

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

## What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 80% | 32 | $23,149 |
| Price -10% | 78% | 36 | $19,616 |
| Volume -20% | 78% | 32 | $16,827 |
| Unit costs +15% | 79% | 33 | $22,591 |

No red flags in these numbers. They are only as good as the inputs: check every cost against a real quote.
