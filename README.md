# BriefReady

Paste a client's request. See what is confirmed, what is unclear and what is missing, with the client's own words beside each point.

<img width="1886" height="898" alt="image" src="https://github.com/user-attachments/assets/17ad3901-9293-4324-8bf6-0e132dd73438" />


Built for HackTheFuture Hackathon (BuildX), Full-Stack Product Engineering track. Solo entry by Manshi Prajapati.

## What it does

1. **Paste** one client message.
2. **Review** each point beside its source. Selecting a point highlights the client's words.
3. **Edit** anything. Facts you add are tagged "Added by you".
4. **Ask** up to five questions, ranked by their effect on scope, date and cost.
5. **Copy the brief** with its deliverables checklist. Open fields still read "To be confirmed".

An AI model suggests points. Ordinary code decides the labels, and **a suggestion whose quote is not in the client's text can never be shown as Confirmed**. "Confirmed" means the client wrote it, not that it is true.

## Run it

Needs Node.js 22 or later.

```bash
npm install
cp .env.example .env.local   # then add your Groq key. The app also works without one
npm run dev                  # http://localhost:3000
```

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

```bash
npm test                  # rules and server route
npx playwright install chromium && npm run test:e2e   # full workflow, desktop and phone, with a stand-in AI
npm run eval              # accuracy without AI
npm run eval -- --ai      # accuracy with AI (needs a key, takes about 12 minutes)
npm run eval -- --plain   # the same requests through a plain AI prompt, for comparison
```

Results are written to `eval/results/`. The 15 held-out requests run only with `--holdout` and are kept for the final test.

**Measured so far, 29 December 2026, 15 development requests, no AI:** 0 of 49 Confirmed labels were false, against 1 of 45 on the first run. The rules were adjusted between those runs using the same requests, so this is not independent evidence of accuracy.

## Privacy and security

- No accounts, database or analytics. Request text is not saved or logged; only an error code is logged if the AI fails.
- With AI on, the text goes to Groq. With AI off, it never leaves the browser.
- Pasted text is displayed only as text. A content security policy is set.
- The rate limit is held in memory per server instance, so it slows misuse but is not a hard cap.

## Known limits

- A real quote can still be attached to a wrong conclusion. That is why the quote is always visible.
- The rules read one sentence at a time. They can miss a change of mind in a later sentence that uses different words.
- Without AI, only common phrasings are recognised. Mixed Hindi and English has basic support.
- The word list and patterns are made for website, app and design requests.


