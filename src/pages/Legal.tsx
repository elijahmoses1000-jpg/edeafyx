import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@appdeploy/client';
import { useSession } from '../lib/session';
import { errMsg } from '../lib/util';

const UPDATED = '25 September 2026';

function Doc({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  return (
    <div className="wrap py-10">
      <article className="legal">
        <span className="eyebrow">Last updated {UPDATED}</span>
        <h1 className="page-title">{title}</h1>
        <p className="lede-sm">{lede}</p>
        {children}
        <p className="hint mt-8">
          Read the <Link to="/terms">Terms of use</Link> and the <Link to="/privacy">Privacy policy</Link> together.
        </p>
      </article>
    </div>
  );
}

export function Terms() {
  return (
    <Doc title="Terms of use" lede="These terms explain what you can expect from EdeafyX and what we expect from you. We wrote them in plain English on purpose.">
      <h2>Using EdeafyX</h2>
      <p>EdeafyX offers courses, a sign dictionary, the Sign Lab, Talk tools, DX the assistant, a community space and an interpreter directory. Anyone can browse. You need an account to enroll, post, book or earn certificates. Keep your sign in details private and tell us if someone else uses your account.</p>
      <h2>Courses and certificates</h2>
      <p>Library courses by EdeafyX Academy are free. Partner organizations publish their own courses and are responsible for their content. A certificate shows that you passed a course's final evaluation at 75 percent or more. It is not a government or professional licence unless the course says so.</p>
      <h2>AI features</h2>
      <p>DX, the lesson tutor, translation and the writing of library lessons use AI. AI can be wrong. Check important facts, and use a qualified professional or interpreter for health, legal, money and emergency matters. DX gives general information, not advice.</p>
      <h2>Interpreter bookings</h2>
      <p>The directory connects you with interpreters. Interpreters set their own rates and decide which requests to accept. Payment, cancellations and the quality of a session are agreed between you and the interpreter. Listings marked as demo are samples and cannot be booked for real work.</p>
      <h2>Community rules</h2>
      <p>Be respectful. Do not post hate, harassment, scams, adverts, other people's private details or anything illegal. Posts that three members report are hidden until a moderator checks them. We can remove content and suspend accounts that break these rules.</p>
      <h2>Your content</h2>
      <p>You own what you post and upload. You give EdeafyX permission to store and show it so the service works, for example to show your post to other members or your course to learners. Organizations confirm they have the rights to the videos they upload.</p>
      <h2>Changes and availability</h2>
      <p>We improve EdeafyX often, and features can change. We try to keep the service available but cannot promise it will never be interrupted. If we change these terms in a way that matters, we will show a notice in the app.</p>
    </Doc>
  );
}

export function Privacy() {
  const s = useSession();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const request = async () => {
    setBusy(true);
    try {
      await api.post('/api/me/deletion-request', {});
      setSent(true);
    } catch (e) {
      s.notify(errMsg(e, 'Could not send the request. Try again.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Doc title="Privacy policy" lede="EdeafyX collects only what it needs to run your courses, bookings and community. We do not sell your data and we do not show adverts.">
      <h2>What we store</h2>
      <p>Your name and email from sign in. Your profile, such as your role, city and preferred sign language. Your course progress, scores, notes and certificates. Your bookings, reviews, community posts, replies and course chat messages. Your access settings are kept in your own browser.</p>
      <h2>Camera and microphone</h2>
      <p>The letter modes of the Sign Lab read your hand on your device, and that video is not recorded or uploaded. The Bridge, the Full sentences mode and video captions send your camera, microphone or chosen video to Sign-Speak, the sign language service that reads and creates the signing. Bridge video goes straight to Sign-Speak. Practice clips and caption videos pass through our server first. EdeafyX does not keep these recordings: a caption video is held in parts only while it is sent, then deleted, and it is deleted from Sign-Speak when the captions are ready, and Sign-Speak may hold deleted files and results for a limited time under its own policy. Live captions use your browser's speech service, and some browsers send that audio to their provider. When you record speech for translation, the clip is sent once to be translated and is not stored by EdeafyX. To stop misuse, we keep a short code made from your internet address with a count of signing requests, not the address itself.</p>
      <h2>AI processing</h2>
      <p>When you message DX, ask the tutor, translate text or generate a report, the text you send is processed by an AI model through our hosting platform to create the answer. Do not include private details you do not need to share.</p>
      <h2>Who can see what</h2>
      <p>Community posts and course reviews show your first name and the first letter of your last name. Organizations see the progress of learners in their own courses. Interpreters see the bookings you send them. Leaderboards show a short name only.</p>
      <h2>Your rights</h2>
      <p>You can delete your own community posts at any time. You can ask us to delete your account data. We aim to follow the Nigeria Data Protection Act 2023 and to answer requests within 30 days.</p>
      <div className="card pad mt-4">
        {sent ? (
          <p style={{ margin: 0 }} role="status">Your request was sent. The team will confirm by email before deleting anything.</p>
        ) : s.signedIn ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p style={{ margin: 0 }}>Ask the team to delete your account and data.</p>
            <button className="btn btn-danger btn-sm" onClick={request} disabled={busy}>{busy ? 'Sending' : 'Request data deletion'}</button>
          </div>
        ) : (
          <p style={{ margin: 0 }}>Sign in to send a data deletion request from your account.</p>
        )}
      </div>
      <h2>Security</h2>
      <p>Data travels over encrypted connections. Every private action checks that you are signed in and allowed to do it, and we limit how fast actions can repeat to stop abuse.</p>
    </Doc>
  );
}
