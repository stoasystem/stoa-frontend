# dist e2e

Playwright against the built `dist/`, with the backend mocked. It runs in the
redesign gate after `npm run build` ([#29](https://github.com/stoasystem/stoa-frontend/issues/29)).

```bash
npm run build
npm run test:e2e:dist
```

## How it works

- **The site.** `support/global-setup.ts` copies `dist/` to `.e2e-dist/site` and
  publishes the copy with the real `scripts/publish-web-release.mjs`; only the
  AWS CLI is stood in for. So `runtime-config.json` and `served-release.json`
  are made by the same code as in production, and the app's startup checks run
  against them unchanged. The site is served at `https://app.stoa-e2e.test`
  inside the browser (`support/site.ts`); the host is https and not
  `localhost` / `staging` / `pilot`, because a production release refuses those.
- **The backend.** Requests to `https://api.stoa-e2e.test` are answered by
  `support/backend.ts`. Each one is first matched to an operation in the
  backend's OpenAPI document; the request body and the mock's reply are both
  checked against it, and an object may carry only the properties its schema
  names; required query parameters must be there and undeclared ones may not.
  A request to an operation the document does not have, or one no mock
  answers, is a problem too. The fixture fails the test if there are any.
- **The content security policy.** Every page is served with production's
  policy (`scripts/content-security-policy.mjs`, #533), enforced, with this
  suite's hosts in production's places; a violation the browser reports is a
  problem. Production sends it from CloudFront, report-only at first.
- **Nothing else.** A request to any other host, or a WebSocket, is refused and
  is a problem; so is a file the site does not have (a 404, as on the CDN,
  instead of index.html). A broken build or a call that would carry the token
  somewhere else cannot pass unseen.
- **The contract.** The OpenAPI document comes from stoa-backend main
  (`docs/api/openapi.json`, [stoa-backend#80](https://github.com/stoasystem/stoa-backend/issues/80)),
  read live like the route inventory. To run against a local export instead:

  ```bash
  cd <stoa-backend>
  PYTHONPATH=src python -c "import json; from stoa.main import app; print(json.dumps(app.openapi()))" > /tmp/openapi.json
  STOA_OPENAPI_PATH=/tmp/openapi.json npm run test:e2e:dist
  ```

  On Windows the import also needs `pip install tzdata` (no system time zones).

## What it covers

`student.spec.ts`: a student signs in and lands on the star map, and stays
signed in across a reload; asks a question, gets the answer, and a reload in
the middle of the next answer picks it up again without sending the question
twice; signs out, which clears the session here and calls `POST /auth/logout`.

`reviewReminder.spec.ts`: with reviews due (`GET /practice/review/summary`), the
star map's corner Murmi is a button with the count, and a tap leads to Murmi's
bubble beside the star, whose link is that star's review; with nothing
scheduled (the mock's default) there is no reminder at all (#593).

`firstScreen.spec.ts`: after a student's reload, the star map's code is asked
for, once, while `/auth/me` is still being answered rather than after it, and
the map follows the account without the page skeleton in between (#415); a
teacher's home does the same, and an administrator's page brings the
administrators' copy along (#456). A page's code refused after a reload (the
teacher's while loaded ahead, before the account) reloads the tab once, and
the document that reload opens waits for the account before asking again.

`chunkFailure.spec.ts`: a page or KaTeX file that cannot be fetched, with
Vite's real preload helper and Chromium's module map. A page reloads the tab
once and, failing again, offers only "Reload page"; KaTeX never reloads it and
is asked for again under a new address; a page that fails after the reader went
back reloads nothing, and offline it waits for the connection; a stylesheet
that failed is put back before the next page that loads is shown, and failing
again holds back no page that never failed on it (#272, #401, #447).

`teacherPractice703.spec.ts`: a teacher picks a student from their own help
requests and a topic from the catalog, by name, previews practice, unticks one
exercise and assigns the other, then sees the student's Assignments with it
marked new; the preview and execute bodies are held to the backend's schema,
and nothing runs off a phone's width (#703). `STOA_E2E_SHOTS=<dir>` saves the
page at desktop and phone width.

`teacherPrepTable704.spec.ts`: a teacher opens a help request and reads the
preparation table first: the first question, the last one before asking for
help, every upload (drawn once) and the related stars, with the detail held to
the backend's schema (stoa-backend#517). The conversation is folded; "Show in
conversation" opens it on that message, focused and in view, at 1280 and 375
px with nothing running off the side (#704). `STOA_E2E_SHOTS=<dir>` saves the
page before and after.

`askMotion.spec.ts`: Ask's phone sheet on the star map opens out of the docked
composer, comes back from a short drag and goes home on a long one; closed, the
docked composer has the draft and the cursor. A desktop's risen Ask goes back
into the composer too. Typing goes on where the cursor was, after closing and
during it.

`attachments.spec.ts`: a photo chosen in Ask is shrunk to a JPEG in the
browser, goes up by intent, part URL, a PUT straight to S3 (answered in
`support/uploads.ts`, which refuses a part whose SHA-256 is not the one signed
for) and `complete`, and the question carries it as `{ uploadId }`; a picture
image moderation refuses (`422 upload_content_blocked`, stoa-backend#138) is
said to be refused in the tray, and the question goes out without it (#512).
The test opens the chooser from the button.

`phoneUpload.spec.ts`: a photo from the phone by QR (#514). The phone's page,
not signed in, takes the code from after the `#` and out of the address, spends
it once on `redeem`, and sends the part to S3 and `complete` with the upload
token only; no request carries the code or a session. An expired or used code
(`404 upload_code_invalid`) is said, and nothing is sent. In Ask, from the +
menu, the QR is checked to encode the phone page's address
with the code after the `#`, a second, signed-out browser sends the photo, and
the computer shows it and adds it only when the student says so.

`teacherReplyImages.spec.ts`: a teacher's picture goes up the same way, as
`help_reply_image`, and the reply carries it as `{ uploadId }`; the student
sees it in Ask as a thumbnail the browser drew, read with their own token from
`/files/attachments/{id}/content` (#513, stoa-backend#145). The test opens
the chooser from the button, as `attachments.spec.ts` does.
`MockBackend` answers a file's bytes with `raw`.

`moderationImage.spec.ts`: an administrator opens an `image_upload` case in the
moderation queue (#538, stoa-backend#139). The image moderation refused is read
with the administrator's token from `/admin/moderation/cases/{id}/image`, drawn
from an object URL and blurred until "Show image"; the case names what it was
blocked for. A deleted image is said to be deleted, and not asked for.

`adminNarrow.spec.ts`: account support's usage card (in German) and the
moderation queue and case, at 375 and 1280 (#640). The page is no wider than
the window, the "Abgeglichen" badge is whole, and the queue's truncated case id
keeps its full value in a title. `STOA_E2E_SHOTS=<dir>` also saves a full-page
screenshot of each.

`meWidth978.spec.ts`: a student's `/me` in each language at 320, 360, 390 and
1280 px, with the answer styles named as the backend names them and the longest
one chosen (#978). The page is no wider than the window and the dropdown stays
in its card. `STOA_E2E_SHOTS=<dir>` saves each.

`exerciseFigures.spec.ts`: an exercise with a question's figure and a drawing
per option, on the practice stage at 1280 and 375 px (#504). The figures are
drawn (an svg with a size, under the question, named by it), the student
answers by an option's letter, and nothing scrolls sideways. The question's
figure also carries an `onload` and paint and a marker from another host
(`URL(`, a CSS escape): cleaned, none of it is left, so nothing is fetched and
the policy has nothing to refuse. Drawn as written, those three loads are
policy violations and the test fails.

`forcedChange.spec.ts`: a student whose password an administrator reset opens
`/ask`, signs in, is sent to the password change with only Help and Log out in
the shell, reloads it, changes the password, and "Continue" opens `/ask`; the
backend is asked for nothing it would refuse during the reset but the sky (#412).

`aboutYouLayout.spec.ts`: "About you" on the home (with its "which one to
start with" row), at 375 x 812, 375 x 667, 390 x 844, 360 x 640, 840 x 760,
1280 x 800 and 1280 x 640, in all four languages, with four subjects: centred,
no part of the card drawn over Ask's docked composer; the buttons keep 12 px
under the chips; a card taller than its room scrolls under the wheel; "Done" is
what is at its own centre; nothing scrolls sideways (#625). On the map at the
same sizes, the "?" and the zoom stand in the status strip, and a nebula's top
line reads whole. `StudentWorld.locale` signs the student in that language.

`firstLanding.spec.ts`: a newcomer signs in to the home, where "About you" is
asked and the galaxy is shown (Murmi's bubble, the start planet's beacon);
choosing the planet opens its star map and the first landing there; a star
map opened before "About you" is answered sends the student home for it and
back to that map after.

`helpStarPausedNotice686.spec.ts`: at 375 x 812 and 390 x 844, with the usage
period ended and cards due for review, the paused notice over the docked
composer keeps clear of the help star, the zoom pair and the review Murmi, and
a tap on the help star opens its dialog (#686: the star stood over the
notice's third line, which also took its taps).

`accountMenu.spec.ts`: at 375 px, the account menu's language and switch-account
lists open on the screen and can be tapped where they are drawn (#162: they
opened at x = -152).

`subjectChange.spec.ts`: another subject on the star map comes in from the side
it stands on, its tree, heading and tally one way, while the
corner buttons stay: from the switcher, a link, back and forward, the arrow
keys, changed in a hurry, to a picked constellation, and with reduced motion.

`subjectLanding.spec.ts`: a planet pressed on the home lands on its subject and
ends on the map at rest, for all four subjects, wide and on a phone, and back; it
waits on the ground for a map that is late and ends by itself if none comes; a
press, a key or the wheel finishes it, Escape or the browser's back turns it
round, pressed twice or changed in a hurry nothing stays over the page; with
reduced motion, in a new tab and from an address opened directly nothing travels.

`pickLayout.spec.ts`: a planet picked on a subject's map moves the others along
their orbits, by the worker the build really ships, under the production content
security policy; let go, all are back to the pixel; one that has moved is picked
where it is seen.

`carouselFarJump.spec.ts`: the carousel turned to a far constellation, by the
pixels of its canvas: never two sets of stars and names at once, the background
stars and the planet below as bright as before.

`askRoomMotion.spec.ts`: Ask on a wide screen goes between its three places
(over the map, the whole window, beside the map) as one surface, sampled every
10 ms on the held clock: first and last frame, longest step, turned round and
closed midway, the map laid out once each way, nothing left behind, reduced
motion, and a star followed at `/ask`. By the pixels of the map: the chosen
star and its name never in two places. Closed from beside, one composer all the
way; an answer that arrives during a move; `/ask` from a notification on a phone.

`askStageMotion.spec.ts`: Ask beside an exercise, on the same clock: the
exercise makes room with the panel, in, out, turned round, again and again and
with another window size on the way; reduced motion; and where it was read.

`lessonMotion.spec.ts`: from one question to the next, on the page's own clock
held still, wide and phone: the next question, the verdict coming and going, the
hint, a passage folding, the lesson's end, both quizzes and their ends, the same
in a review, reduced motion,
and pressing, resizing and leaving on the way. The lesson is in
`support/lessonFlow.ts`.

`murmiBubbles.spec.ts`: each of Murmi's small bubbles (by a star, by the
carousel's card, the map's tips, the home's, Ask's tour, the stage's), wide and
on a phone, comes out of what it is about and goes back into it without a jump,
on a clock held still (`support/clock.ts`); Escape on the way in, the map
pulled under one, the tip in a phone's card, and reduced motion.

`pageChange.spec.ts`: a page opened from the foot of a long one starts at its
top, with its heading focused under the sticky bar, and Back from it (a long
page too) gives the first one back where it was read; the star map, a
full-height page, opens with its bar and heading on the screen (a check: the
browser already puts such a page at the top, on a desktop); the sign-in page
at `/` names itself in the tab and is announced on arriving from another page
(#448).

`controls.spec.ts` holds three controls. One is a negative control marked
`test.fail()`: it fails while the app renders, and passes -- turning the suite
red -- if it stops rendering. One sends a reply that breaks the contract and
asserts the exact problem the check reports. One adds an inline script to the
page and asserts that it did not run and that the violation was caught.

No retries. A test that needs one is a finding.

## What it cannot catch

- **The mocks are ours.** The contract check proves a mock describes fields
  and types the backend declares, not that the backend behaves that way (order
  of calls, status on a given input, timing).
- **Untyped operations are not checked.** An operation whose OpenAPI schema is
  empty accepts anything. None of the operations mocked here is untyped since
  [stoa-backend#81](https://github.com/stoasystem/stoa-backend/issues/81) gave
  `GET /adaptive/students/me/memory` its model; the open parts inside it
  (`memorySnapshots`, `strengthTopics`, extra keys in list items) accept anything.
- **Path parameters are not validated**, only matched; query parameters are
  checked for presence, not for their values.
- **Error replies are checked only where the backend declares them.** Since
  stoa-backend#81 the backend declares the 401 of every operation that takes a
  bearer token and of sign-in, refresh and sign-out, the 409 of the generation
  progress and the 404 of the teacher-help status; a mock's reply there is held
  to that schema. Any other 4xx is held to FastAPI's `{ detail }` envelope only,
  and so is a 422 the backend raises itself (`detail` an object, not the
  request-validation list the document declares for 422): an upload's
  `upload_content_blocked`, say. Which codes exist is asserted from the
  document's own enum where a test depends on one (`contract.enumOf`).
- The star map still reads fixture data, so the knowledge-map read model is
  not exercised; when #48 connects it, its mock must be added here.
- Chromium on a desktop viewport only. No real Cognito, Bedrock or SES.
