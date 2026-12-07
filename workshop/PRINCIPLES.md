# Principles (core, for every style)

One page. Rules specific to one style belong in its style package (`styles/<style>/`). Test: if a sentence can only be justified by saying "for style X", move it there. Use the current package rules rather than older external rulebooks.

## Image
1. **Every shot contains an event other than camera movement.** If an action conveys the same thing as a sign or counter, prefer the action.
2. **The film's main subject is its sharpest and most colourful object.** Nothing in front of it: no glass and no haze.
3. **Every shot has a hero,** and only accepted objects may be heroes (`ACCEPTANCE.md`).
4. **Never repeat an image.** Rooms and characters may return, but bring something new each time. **What is shown comes from the topic;** use a reference motif only when the topic needs it.
5. **The camera does exactly what the shot list says.** Use templates rather than automatic choices: no randomness derived from time, no silent interventions.
6. **Events attach to words,** never to converted timestamps. The voice is the film's clock.
7. **Show numbers only with meaning:** the image must explain what they describe. Otherwise leave them in subtitles.
8. **Build original reconstructions.** Look up the real thing first and use its recognisable shape and characteristic parts. Characters, logos, game scenes and illustrated characters may need a close reconstruction for the topic. Do not copy third-party files into the package without a distribution licence; record sources and applicable permissions.

## Construction
9. **One file per scene and per object.** `anim(tl)` reconstructs the complete state from time and stores no state. No central reset list.
10. **Normally formatted code,** with lines no longer than 140 characters.
11. **Geometry:** never put two surfaces in the same plane; separate layers. Objects need supports. Use IK to position arms at target heights. Characters must not intersect. The check must report 0/0.
12. **Repeated textures use mipmaps and anisotropic filtering,** otherwise they shimmer.
13. **Depth of field measures without decoration:** light cones, glass, dust and glow spots use `userData.noDepth`.
14. **Attachments switch with their parent:** make them children of the same group.
15. **Do not animate shared materials.** An object that changes colour needs its own material.
16. **Checks report findings; they do not change the image.** Only geometry is a hard image-construction gate.

## Sound
17. **No effect louder than the voice minus 8 dB.** Target -14 LUFS; quiet music throughout. Use ambience only for audibly identifiable locations, with no humming bed.
18. **Use good finished sounds** (CC0: Kenney, HoliznaCC0), recording the licence of every new file. One accent per event.

## Script
19. **Verify facts before writing,** using primary sources first. Fact checking and the cold-viewer check happen before voice generation; repeat them after every script change.
20. **Script quality comes before any duration target.** Use simple, concrete, naturally spoken language that a child could follow.

## Working method
21. **The builder looks at the images:** reference strips at the start, own strips in each review round.
22. **Record the source revision at the start and end of a work session** and before a script changes multiple files. Use `git rev-parse --short HEAD` when working in Git; otherwise record the source snapshot in the project files. Do not create commits without authorisation.
23. **The user receives one final video file.** Before production, show the complete script in chat and wait for explicit approval; topic confirmation is a separate earlier stop. Record these approvals in `script.md`. Keep working state in project files rather than handover notes.
24. **A new fault first becomes an engine default, then a check, then an illustrated reference example, and only lastly a sentence here** (`WORKFLOW.md`).
