# Box-figure style: script

These rules supplement `workshop/SCRIPT.md`. They describe the narrative structure of a box-figure explainer.
Use them as practical guidance, not a reason to imitate another creator's stories or wording.

## 1. Short structure
Plan roughly 50–55 seconds as a direction, never a reason to cut away the explanation. At Kokoro speed 1.0, roughly 2.8 words/s
means about 140–155 words before allowing for pauses. Measure the actual narration. The earlier 185–200-word target assumed
a faster voice and is not the default for this kit.

1. **Opening, one sentence:** use one of the openings in section 2. Hold back the resolution.
2. **Why it matters, within the first ten seconds:** what is the thing, and why is it remarkable?
3. **Mechanism in the second person:** “To understand why, imagine ...”, followed by a chain of conditions, with a number where useful.
4. **Turn:** a phrase such as “But here's where it gets crazy” is only a signal. The following event must actually change the situation
   or the viewer's understanding. A larger number or more of the same problem does not supply a requested twist.
5. **Climax:** a concrete person or event, date and amount where relevant and supported.
6. **Ending with “So ...”:** reinterpret the opening, with irony or advice. Finish on the last meaningful word.

Reference pacing often includes 13–20 numbers per minute, but there is no quota. Every important number needs a picture that
shows its meaning: a counter, reel, scale or calendar. Otherwise it remains only a yellow subtitle.

## 2. Openings: choose one
1. **Strange action:** someone does something unreasonable and the reason stays open. Use 7–14 words, past tense, one object
   and one action. This is the strongest opening and usually the easiest to animate.
2. **Number plus contradiction:** hint at the cause without revealing it, for example “... and the owner replied with four words.”
3. **Unreasonable behaviour with a price:** someone pays for something apparently worthless.
4. **A power for the viewer, in a what-if:** state the premise immediately with “Imagine if you ...” or “What if you ...”. Use “you/your”
   throughout; a figure's internal name does not belong in the narration. Do not put an everyday scene before the premise and delay it.

**Avoid these weak patterns:** insider role-play (“You're a pro X player ...”), ending with a question, opening with lists or comparisons,
**statistics without a person**, and revealing the resolution in the first sentence.

## 3. Language
- Choose a deliberate narrator tone for the topic:
  - **Explainer:** calm, crisp, clear narrator. No shouting, questions to the viewer, or requests to like and subscribe.
  - **Comedy / what-if:** deadpan contrast, fast escalating absurdity, crisp short punchlines, and distinct spoken-quote beats. Use `*asterisks*` on key numbers and payoff words so yellow subtitles fire, and use per-line pause control (`N|Sentence|0.35`) when a punchline needs a deliberate beat.
- Use simple, concrete, naturally spoken language that a child could follow. Longer sentences may flow with commas when clear
  (around 15 words was a useful reference median); use a short sentence as a deliberate beat, for example “1.2 is low.”
- Explain scale through everyday comparisons, such as “worth more than a car”.
- Topics requiring no specialist scene knowledge work best: history, inventions, fraud and tricks, money, everyday life, and game stories
  whose central event anyone can understand.

## 4. Questions for the script critic
In addition to the core questions:
1. Which opening from section 2 is being used? Does it hold back the resolution?
2. Does the turn arrive in the right place, and does the ending return to the opening?
3. **Does every sentence have an action that can be shown, and who performs it?** Rewrite sentences with no actor.
4. Can one thread, the main figure or a machine (`STYLE.md`, section 3), run through the whole script?
5. Can the prefabs in `EVENTS.md` tell every sentence? Which part would need a new setting?
6. If a what-if with a twist was requested, what would already be expected from its premise, and what does the real turn change?
   Are the figure's goal and choices understandable? Easy animation and existing objects do not replace an interesting story
   (`workshop/SCRIPT.md`, rule 11).
