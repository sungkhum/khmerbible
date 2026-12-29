# Khmer Bible reader

## Start frontend work with Emil’s skills

For every user-facing change, including small fixes to the reader, study panes, navigation and share cards, read and apply [Emil Kowalski’s](https://github.com/emilkowalski/skills) `emil-design-eng` skill before editing. Inspect the current interaction and reuse the existing CSS, typography and motion variables.

Choose additional skills by task.

| Change | Skill |
| --- | --- |
| Phone controls, safe areas or sheets | `mobile-native` and, for drags, `gestures` |
| Loading, fonts or content that shifts | `fix-layout-shift` |
| New or changed motion | `improve-animations review` after implementation, `improve-animations performance` for dropped frames |
| Long labels, narrow screens or empty results | `break-ui` |

Older installations have separate `animate`, `review-animations` and `animation-performance` skills. Use the matching version. If a skill is unavailable, look for its `SKILL.md` in the installed skills or upstream and continue with the checks below.

## Protect the reading experience

- Keep the NeuBible-inspired layout quiet. Give Khmer scripture visual priority, keep chapter changes within thumb reach and reveal study tools on demand. Check actual Khmer above and below the baseline, especially at larger type sizes.
- Render readable text and usable navigation before study data finishes loading. Reserve space for controls and apply the theme early. Keep the selected verse in place as links appear or panels close. Target zero unexpected layout shift on cold loads.
- Keep keyboard and repeated navigation immediate. For drawers and feedback, use short, interruptible CSS transitions on explicit properties, preferably `transform` and `opacity`. Reuse the easing variables in `reader/app.css`. Respect reduced motion, gate hover effects to capable pointers and restore focus on dismissal.
- Keep featured and sharing images modern with the blue Bible mark and legible Khmer type. Avoid Cambodian landscapes. For card changes, check the homepage and a book URL for matching Open Graph and X metadata and a working 1200 × 630 image.

## Translation and study updates

When a new translation, note or dictionary entry changes what readers see, check the generated preview with real public examples. Test long Khmer book names, stacked vowel signs and bilingual notes at large type sizes on phones and desktops. Verify that lines wrap without clipping, verse links still select the intended words and study panels preserve the reading position.

Fix presentation in the reader source or generator. Keep the wording, verse numbering, draft notices, source credits and licenses intact during UI work. Use public preview data for screenshots and test fixtures. Keep unpublished drafts, editorial discussions, raw exports and generated bundles out of Git.

## Verify the change

Edit source in `reader/`, `ui/`, `src/` or `brand/`. Rebuild generated pages with `npm test`. See `README.md` for data and Playwright setup. For reader changes, run `npm start` and check the local server from another terminal.

```sh
node test/navigation.cjs http://127.0.0.1:8080
node test/occurrences.cjs http://127.0.0.1:8080
node test/dictionary.cjs http://127.0.0.1:8080
```

Inspect the changed flow on a narrow phone and desktop in both themes. Try rapid open and close, keyboard focus and reduced motion. On a throttled cold load, jump to John 3:16 while study data is loading and verify that the verse stays put. For cross-book changes, also run the navigation test without the URL to check offline files. Report what you verified and any gaps.
