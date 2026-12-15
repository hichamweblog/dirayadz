# Guided learning — rollout notes

The unit index opens `?tab=overview`. Old `lesson`, `review`, `practice` and `exam` links and report identifiers remain valid. `item` selects an existing section, practice item or written parent within the authorized loader result. Opening the overview does not overwrite the student's resume position. Today continues the last activity.

## What the figures mean

The visible tabs are الدرس، المراجعة، التدريب، الامتحان. Today links to the last accessible item, and lists up to three other recently visited units. The reader also offers an approximate within-section bookmark in the current tab, scoped to account, season, unit and section. Only a position is stored; it is not a completion mark. With storage disabled the server section remains the fallback.

- Reading counts the active sections marked read. The overview does not infer understanding from a page view.
- Practice counts distinct items with attempts. For the bank, the latest response for each item controls its status. For the round, the most recent response per distinct item in that round controls the summary. Open answers are self-assessed, never included in objective accuracy.
- Review counts due states for visible cards. The scheduled deck precedes optional study materials. The existing server FSRS queue and ratings remain authoritative.
- Written questions count once per parent with active parts. All parts need attempts to count as fully attempted. Revealing a model and self-assessing are separate actions. A partial parent is still partial even when an individual part has been assessed.
- `/units?bank=true` joins the two banks in a server read model, without duplicating question records. It scopes visibility by unit access and publication state; progress by user and season. A BAC tag or import filename does not establish authenticity.

## Editorial workflow

Open the quality panel in the unit editor. Check each listed parent, its parts, source, explanation, answer and criteria. Select an active primary concept for practice and the applicable concepts for each written part. Only existing same-unit links to active sections drive topic filters and checks. Do not infer links from prompt similarity. Resolve legacy invalid references manually; there is no automatic content rewrite. New written questions start as suggested drafts.

No schema migration is needed. Existing IDs, seasonal activity, source fields, protected answer tables and revision paths are reused. Unsent responses and retry identifiers are tab-session drafts scoped by account, season, unit and mode. They are not synced between devices. Submitted work and the last unit position use the existing database functions.

## Checks before release

1. Compare an owner preview with an eligible student: on the 2026-12-14 audit U02 had 36 active written parents, 11 published (9 BAC-tagged, 2 extraction), 25 drafts. Recount after editorial changes. Confirm a free student sees no paid prompts.
2. From Today, filter by prior error, open the question, answer and retry. Confirm the latest response updates the bank. Navigate away from an unsent answer and back in the same tab.
3. Submit a multipart written answer, reveal, assess, reopen and retry. Verify a prior attempt on a different parent does not hide submission. Check offline errors preserve input.
4. On a staging unit, link a question, preview the section, restore a revision and verify original part IDs and attempt history. Review source texts exactly as stored.

Verified paper provenance, versioned publication, rubric scoring and complete simulated papers require further editorial and schema work. Keep those separate from self-paced preparation.
