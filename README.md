# EdeafyX

EdeafyX is a free web app where Deaf and hard of hearing people learn, and talk with hearing people. A Deaf person signs and the phone speaks. A hearing person speaks and an ASL signer signs it back.

Live app: https://edeafyx-05h21i.v2.appdeploy.ai/ (no account needed for anything below)

Built for the Sign-Speak IRIS 5 Hackathon on the Sign-Speak API.

## Try it

| What | Where |
| --- | --- |
| Live conversation in ASL and speech | [`/#/bridge`](https://edeafyx-05h21i.v2.appdeploy.ai/#/bridge) |
| Captions for a signed video (VTT and SRT) | [`/#/bridge?tab=captions`](https://edeafyx-05h21i.v2.appdeploy.ai/#/bridge?tab=captions) |
| Practise a full sentence | [`/#/lab`](https://edeafyx-05h21i.v2.appdeploy.ai/#/lab), then Full sentences |
| Any course page signed in ASL | [`/#/courses`](https://edeafyx-05h21i.v2.appdeploy.ai/#/courses), open one, then Watch in ASL |
| Any language to ASL video | [`/#/talk`](https://edeafyx-05h21i.v2.appdeploy.ai/#/talk), then Any language to signs |

The Bridge and the Sign Lab have a "Sign-Speak API activity" panel. It lists each call with its status, time and request id.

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

There is no Sign-Speak SDK for JavaScript yet, so the two clients are written here: [`src/lib/signspeak.ts`](src/lib/signspeak.ts) for REST and [`src/lib/signspeak-live.ts`](src/lib/signspeak-live.ts) for WebRTC.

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

The first commit is EdeafyX as it was on 26 September 2026: courses, a sign dictionary, fingerspelling on the device, Talk and the community. The second commit is the Sign-Speak work. `git diff` between them shows exactly what is new.

## Run it

You need Node 20.19 or newer and a Sign-Speak **publishable** key (`s8k_pk_...`) from [app.sign-speak.com](https://app.sign-speak.com).

```bash
npm install
cp signspeak.example.json public/signspeak.json   # then put your key in it
npm run dev:local                                  # http://127.0.0.1:5199
node scripts/verify-signspeak.mjs                  # signs a sentence, reads it back with IRIS 5
```

`dev:local` uses a small stand-in for the AppDeploy client ([`dev/appdeploy-client.ts`](dev/appdeploy-client.ts)) and reads courses from the live site. Sign in only works on the deployed site. `public/signspeak.json` is ignored by git, and the app refuses any key that is not publishable.

## Layout

```
src/pages/Bridge.tsx          live conversation and captions page
src/components/SignCoach.tsx  sentence practice
src/components/AslPlayer.tsx  signs any text, one sentence at a time
src/components/Captioner.tsx  VTT and SRT captions
src/lib/                      Sign-Speak clients, meaning check, sign data
backend/                      AppDeploy routes: courses, community, translation, signed clip index
tests/tests.json              browser tests that run on each deploy
```

The app is React 19, Vite and Tailwind, hosted on AppDeploy.

## Limits

IRIS 5 and the avatars work in American Sign Language and English. They make mistakes. EdeafyX tells people to use a qualified interpreter for health, legal and money matters.
