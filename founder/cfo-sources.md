# Sources for numbers.json

| Input | Value | Source |
| --- | --- | --- |
| Price | $25/mo | User decision (Growth plan) |
| Stripe fee | 2.9% + $0.30 = $1.03 | Stripe published US card pricing (check your country's rate; Razorpay India is ~2% + GST) |
| Email | $0.20 | Amazon SES published price $0.10 per 1,000 emails, ~2,000 emails per user per month (estimate) |
| Infra | $0.50 | Estimate: one small server + SQLite/Postgres shared across users |
| LLM PDF parsing | $0.15 | Estimate: only messy PDF lines go to a model; not built yet |
| Support | $0.75 | Estimate: ~3 minutes of founder time per user per month |
| Fixed costs | $705/mo | Estimates: hosting $60, tools $45, ads $600. No salary. |
| Startup | $1,950 | Estimates: legal review $600, brand $150, launch $1,200 |
| Ramp | 8 to 260 subscribers | Estimate. No buyer panel was run, so it is not sanity-checked. |
