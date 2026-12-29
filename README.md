# EdeafyX

EdeafyX is a free web app where Deaf and hard of hearing people learn, talk with hearing people, book interpreters, meet each other and get answers in their own language. On the Bridge, a Deaf person signs and the phone speaks. A hearing person speaks and an ASL signer signs it back.

Live app: https://edeafyx-05h21i.v2.appdeploy.ai/

We are presently engaging a Deaf community of over 3,000 people.

Built by VerionX. The live signing runs on Sign-Speak and its IRIS 5 models, and was made for the Sign-Speak IRIS 5 Hackathon.

## What EdeafyX does

| Section | What you can do there | Account |
| --- | --- | --- |
| [Bridge](https://edeafyx-05h21i.v2.appdeploy.ai/#/bridge) | Hold a live two-way conversation. Signing becomes English text and a voice. Speech becomes captions and a signing avatar | No |
| [Video captions](https://edeafyx-05h21i.v2.appdeploy.ai/#/bridge?tab=captions) | Upload a signed video, get timed English captions, fix any line, download VTT or SRT | No |
| [Courses](https://edeafyx-05h21i.v2.appdeploy.ai/#/courses) | Search 1,003 free courses, from reading and sign language to coding, business and rights. Course pages and lessons can be watched in ASL. Each course has a check after every module and a certificate | To enrol |
| [Signs](https://edeafyx-05h21i.v2.appdeploy.ai/#/signs) | Look up 1,999 words. A digital signer shows the sign on repeat, or fingerspells the word when it has no full sign | No |
| [Sign Lab](https://edeafyx-05h21i.v2.appdeploy.ai/#/lab) | Fingerspell to your camera, take letter challenges and phrase drills, learn the alphabet, and practise full sentences that IRIS 5 checks | No |
| [Talk](https://edeafyx-05h21i.v2.appdeploy.ai/#/talk) | Read live captions, type and have it spoken, turn text into signs, or write in any language and get an ASL video | No |
| [Community](https://edeafyx-05h21i.v2.appdeploy.ai/#/community) | Read posts by topic. Post, reply and like. Three reports hide a post until a moderator checks it | To post |
| [Interpreters](https://edeafyx-05h21i.v2.appdeploy.ai/#/interpreters) | Find an interpreter by city, sign language, specialty, hourly rate, and remote or on site. Send a booking request | To book |
| [My space](https://edeafyx-05h21i.v2.appdeploy.ai/#/dashboard) | See your courses, progress, certificates and bookings in one place, with daily quests, streaks and badges | Yes |
| [DX](https://edeafyx-05h21i.v2.appdeploy.ai/#/dx) | Ask the Deaf access assistant in English, Yoruba, Hausa, Igbo, Pidgin, French or any language. It finds courses, explains rights and points to the right page | No |
| [Access settings](https://edeafyx-05h21i.v2.appdeploy.ai/#/access) | Change text size, contrast, signer size, captions, motion and visual alerts | No |

### Who it is for

* **Learners** take courses, practise signing, earn certificates and book interpreters.
* **Interpreters** list their languages, city and hourly rate. Organizations and learners send booking requests, and the interpreter accepts or declines each one.
* **Organizations** publish courses, run cohorts with waitlists, post announcements and see reports on learning gains.
* **Families, nurses, teachers and employers** learn to sign, and use the Bridge when no interpreter is there.

### On the device and on the server

Fingerspelling runs on the device: the Sign Lab follows 21 points on the hand and reads 24 static ASL letters, and that video is not uploaded. Live signing on the Bridge goes from the browser straight to Sign-Speak. EdeafyX does not receive or record it.

## Sign-Speak in the app

The API key is an encrypted secret on the server. It is never in the page or in this repository.

* The browser asks the server for one job at a time, such as "sign this sentence". The server builds the request, checks it and applies limits.
* For a live call the server returns a client secret that opens one call and expires in a minute. The live camera and microphone then go straight from the browser to Sign-Speak.
* Practice clips and caption videos pass through the server on the way. Caption videos are held in parts only while they are sent, then deleted.

## Where IRIS 5 fits

| Model | Job in EdeafyX | Why this size |
| --- | --- | --- |
| `iris.5.glimpse` | Words appear while the person is still signing | Fastest |
| `iris.5.glance` | Settles the live sentence before it is spoken | Made for live, short sentences |
| `iris.5.view` | Checks a recorded practice sentence | More accurate, and the learner can wait a little |
| `iris.5.gaze` | Writes timed captions for a recorded video | Most accurate on longer video |

## Endpoints used

| Endpoint | Used for |
| --- | --- |
| `POST /realtime/client_secrets`, `POST` `PATCH` `DELETE /realtime/calls` | One WebRTC call that carries sign recognition, speech recognition and the signing avatar |
| `POST` `GET /sign/translations` | Practice checks and video captions |
| `POST` `GET /sign/generations` | Lessons, course pages and typed or translated text signed in ASL (`slg.3.md`) |
| `POST /audio/speech` | The voice that speaks a signed sentence (`tts.1`) |
| `POST` `GET` `DELETE /files` | Uploads for captions, deleted when the captions are ready |
| `POST /feedback` | "Fix this" sends the signer's correction to Sign-Speak |

The code is in three files: [`backend/signspeak.ts`](backend/signspeak.ts) holds the key and calls the API, [`src/lib/signspeak.ts`](src/lib/signspeak.ts) asks the server for jobs, and [`src/lib/signspeak-live.ts`](src/lib/signspeak-live.ts) runs the WebRTC call.

## How a conversation runs

```mermaid
flowchart LR
  C[Camera] -->|WebRTC| S[Sign-Speak session]
  M[Microphone] -->|WebRTC| S
  S -->|iris.5.glimpse, then iris.5.glance| T[English text]
  T -->|under 0.9: ask the signer first| Q[Check or fix]
  T -->|0.9 or more: 3 seconds to stop it| V[tts.1 speaks]
  S -->|asr.1| E[English captions]
  S -->|slg.3 avatar video| A[ASL signer on screen]
```

Decisions worth knowing:

* **The signer stays in control.** IRIS 5 can misread a sentence. A low score is never spoken without a tap. A high score still waits three seconds with a Stop button.
* **Frames before pixels.** The camera asks for 640 by 480 at 30 frames a second and tells WebRTC to keep the frame rate. In testing, dropped frames caused more errors than a smaller picture.
* **Small clips.** A solid backdrop makes a signed sentence about 0.1 MB. The default backdrop gave 4 to 12 MB. This matters on mobile data.
* **Sign once, replay for everyone.** [`backend/signspeak.ts`](backend/signspeak.ts) keeps a hash and a generation id, so a lesson line is signed once. No video or text is stored there.
* **WebM length.** Browsers record WebM without a duration and Sign-Speak rejects that. [`src/lib/webm.ts`](src/lib/webm.ts) writes the length into the file.

## What was built in the submission period

The first commit is EdeafyX as it was on 26 September 2026: courses, a sign dictionary, fingerspelling on the device, Talk and the community. The second commit is the Sign-Speak work. `git diff` between them shows exactly what is new. Later commits move the API key to the server, fix small layout faults and improve this page.

## Run it

You need Node 20.19 or newer.

```bash
npm install
npm run dev:local   # http://127.0.0.1:5199, uses the live server, so no key is needed
```

`dev:local` uses a small stand-in for the AppDeploy client ([`dev/appdeploy-client.ts`](dev/appdeploy-client.ts)) and uses the live server. Sign in only works on the deployed site.

To check the Sign-Speak loop with your own key from [app.sign-speak.com](https://app.sign-speak.com), put `SIGNSPEAK_API_KEY=your-key` in a file called `.env`, which git ignores, then run:

```bash
node --env-file=.env scripts/verify-signspeak.mjs   # signs a sentence, reads it back with IRIS 5
```

To deploy your own copy on AppDeploy, add `SIGNSPEAK_API_KEY` as an app secret.

## Layout

```
src/pages/Bridge.tsx          live conversation and captions page
src/components/SignCoach.tsx  sentence practice
src/components/AslPlayer.tsx  signs any text, one sentence at a time
src/components/Captioner.tsx  VTT and SRT captions
src/lib/                      Sign-Speak clients, meaning check, sign data
src/pages/                    one file per section: Courses, Dictionary, Lab, Talk, Community, Interpreters, Dashboard, DXPage
backend/                      AppDeploy routes: courses, community, bookings, DX, translation, and the Sign-Speak key and calls
tests/tests.json              browser tests that run on each deploy
```

The app is React 19, Vite and Tailwind, hosted on AppDeploy.

## Limits

IRIS 5 and the avatars work in American Sign Language and English. They make mistakes. EdeafyX tells people to use a qualified interpreter for health, legal and money matters. DX gives general information, not medical, legal or money advice.
