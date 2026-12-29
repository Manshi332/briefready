# BriefReady

Paste a client's request. See what is confirmed, what is unclear and what is missing, with the client's own words beside each point.

![The review screen, with the client's message on the left and the labelled brief on the right](docs/review.png)

Built for HackTheFuture Hackathon (BuildX), Full-Stack Product Engineering track. Solo entry by Manshi Prajapati.

## What it does

1. **Paste** one client message.
2. **Review** each point beside its source. Selecting a point highlights the client's words.
3. **Edit** anything. Facts you add are tagged "Added by you".
4. **Ask** up to five questions, ranked by their effect on scope, date and cost.
5. **Copy the brief** with its deliverables checklist. Open fields still read "To be confirmed".

An AI model suggests points. Ordinary code decides the labels, and **a suggestion whose quote is not in the client's text can never be shown as Confirmed**. "Confirmed" means the client wrote it, not that it is true.

**Live site:** https://briefready-mocha-five.vercel.app

## Run it

Needs Node.js 22 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. To use the AI, copy `.env.example` to `.env.local`, add your Groq key and restart. The app also works without a key.

| Variable | Needed | Purpose |
|---|---|---|
| `GROQ_API_KEY` | For AI mode | Kept on the server. Without it, the app uses word patterns |
| `GROQ_MODEL` | No | Default `openai/gpt-oss-120b` |
| `RATE_LIMIT` | No | AI requests per visitor per minute, default 10 |

To deploy, import the repository in Vercel, add `GROQ_API_KEY` under Environment Variables, and deploy.

## Rules the code enforces

All in [`src/lib/engine.ts`](src/lib/engine.ts).

- A quote must appear in the pasted text as whole words, after spacing, case and punctuation marks are standardised. Otherwise the suggestion is rejected and listed.
- A number, date or currency in a value must also be in its quote.
- A vague term in a quote changes the label to Unclear. The word list is checked every time, with or without AI.
- A launch date needs a calendar day. A budget needs an amount and a currency.
- Two different dates or budgets are shown together as Unclear.
- Things the client rules out are rejected. Things the client is unsure about are Unclear.
- Unclear and Missing fields never hold a value. The checklist accepts only confirmed items.

## Structure

| Path | Contents |
|---|---|
| `src/lib/engine.ts` | Quote check and label rules |
| `src/lib/vague.ts`, `facts.ts`, `text.ts` | Word list, numbers and dates, quote matching |
| `src/lib/ai.ts` | Prompt, strict JSON schema and the single AI call |
| `src/lib/rules-extract.ts` | Word patterns used when the AI is off or fails |
| `src/app/api/brief/route.ts` | Server route: limits, AI call, fallback |
| `src/components/` | Interface |
| `eval/` | 30 invented, labelled requests, the accuracy test and its results |
| `tests/` | Unit tests and browser tests |

## Tests

| Command | What it checks |
|---|---|
| `npm test` | Rules and server route |
| `npm run test:e2e` | Full workflow on desktop and phone sizes, with a stand-in AI. First run `npx playwright install chromium`, or set `CHROME_PATH` to an installed Chrome |
| `npm run eval` | Accuracy without AI |
| `npm run eval -- --ai` | Accuracy with AI. Needs a key and takes about 12 minutes |
| `npm run eval -- --plain` | The same requests through a plain AI prompt, for comparison |

Results are written to `eval/results/`. The 15 held-out requests run only with `--holdout` and are kept for the final test.

### Results on 29 December 2026

| Test | Status | Result |
|---|---|---|
| Rules and server route | Done | 67 of 67 passed |
| Browser workflow, desktop and phone sizes | Done | 15 of 15 passed, with a stand-in AI |
| Automated accessibility check (axe) | Done | No failures found on either screen |
| Accuracy without AI, 15 development requests | Done | 0 of 49 Confirmed labels were false, against 1 of 45 on the first run |
| Live site, checked by hand | Done | One request with the real AI, one with conflicting dates and budgets, and both copy buttons |
| **Accuracy with AI, 15 development requests** | **Remaining** | Started, but stopped by the AI provider's request limit. No result yet |
| Plain AI prompt, for comparison | Remaining | Planned for Round 3 |
| 15 held-out requests | Remaining | Kept unscored for the final test |
| Screen reader, and 3 to 5 freelancers | Remaining | Planned for Round 3 |

The rules were adjusted between the two no-AI runs using the same requests, so those figures are not independent evidence of accuracy.

## Privacy and security

- No accounts, database or analytics. Request text is not saved or logged; only an error code is logged if the AI fails.
- With AI on, the text goes to Groq. With AI off, it never leaves the browser.
- Pasted text is displayed only as text. A content security policy is set.
- The rate limit is held in memory per server instance, so it slows misuse but is not a hard cap.

## Known limits

- The free AI plan allows 100 requests a day. After that, the app uses word patterns and tells the user.
- A real quote can still be attached to a wrong conclusion. That is why the quote is always visible.
- The rules read one sentence at a time. They can miss a change of mind in a later sentence that uses different words.
- Without AI, only common phrasings are recognised. Mixed Hindi and English has basic support.
- The word list and patterns are made for website, app and design requests.
