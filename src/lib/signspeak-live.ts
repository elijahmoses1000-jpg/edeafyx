import { API, SignSpeakError, ask } from './signspeak';
import type { Segment } from './signspeak';

/*
 * One Sign-Speak WebRTC call. A single peer connection can carry:
 *   camera  -> IRIS 5 sign recognition   (slr)
 *   mic     -> speech to text            (asr)
 *   text    -> live signing avatar video (slg), returned on the incoming video track
 * Results arrive as JSON on the "sign-speak-events" data channel.
 */

export type Modality = 'slr' | 'asr' | 'slg';

export interface LiveEvent {
  type: string;
  item_id?: string;
  model?: string;
  text?: string;
  segments?: Segment[];
  confidence?: number | null;
  queue_position?: number | null;
  state?: 'signing' | 'idle';
  status?: string;
  reason?: string;
  fatal?: boolean;
  error?: { code?: string; message?: string; fatal?: boolean };
  usage?: { input_seconds: number };
}

export interface LiveOptions {
  modalities: Modality[];
  camera?: MediaStream | null;
  mic?: MediaStream | null;
  avatar?: string;
  onEvent: (e: LiveEvent) => void;
  onAvatar?: (stream: MediaStream) => void;
}

interface Minted {
  client_secret: { value: string };
  ice_servers: RTCIceServer[];
}

/** Enough detail for hands and face, and light enough to keep 30 frames a second on a modest phone. */
export const SIGN_CAMERA: MediaTrackConstraints = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' };

export class LiveCall {
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private secret = '';
  private callUrl = '';
  private pending: (RTCIceCandidate | null)[] = [];
  private closed = false;
  private o: LiveOptions;

  constructor(o: LiveOptions) {
    this.o = o;
  }

  async open(): Promise<void> {
    const o = this.o;
    const minted = await ask<Minted>('post', 'session', { modalities: o.modalities, avatar: o.avatar });
    if (this.closed) return;
    this.secret = minted.client_secret.value;

    const pc = new RTCPeerConnection({ iceServers: minted.ice_servers });
    this.pc = pc;
    this.channel = pc.createDataChannel('sign-speak-events');
    this.channel.onmessage = (m) => {
      try {
        o.onEvent(JSON.parse(m.data) as LiveEvent);
      } catch {
        /* not an event we can read */
      }
    };
    pc.ontrack = (e) => {
      if (e.track.kind === 'video' && o.modalities.includes('slg')) o.onAvatar?.(new MediaStream([e.track]));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && !this.closed) o.onEvent({ type: 'error', fatal: true, error: { code: 'connection_failed', message: 'The video connection dropped. Start again.' } });
    };

    // The server reads the first media section as audio and the second as video.
    const mic = o.mic?.getAudioTracks()[0];
    if (mic) pc.addTrack(mic, o.mic!);
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    const cam = o.camera?.getVideoTracks()[0];
    if (cam) {
      // Signing is movement. On a slow phone or link, drop picture size before frames.
      cam.contentHint = 'motion';
      const sender = pc.addTrack(cam, o.camera!);
      const p = sender.getParameters() as RTCRtpSendParameters & { degradationPreference?: string };
      p.degradationPreference = 'maintain-framerate';
      sender.setParameters(p).catch(() => undefined);
    }
    else pc.addTransceiver('video', { direction: 'recvonly' });

    pc.onicecandidate = ({ candidate }) => {
      this.pending.push(candidate);
      if (this.callUrl) this.trickle();
    };
    await pc.setLocalDescription(await pc.createOffer());

    const res = await fetch(API + '/realtime/calls', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + this.secret, 'Content-Type': 'application/sdp' },
      body: pc.localDescription!.sdp
    });
    if (res.status !== 201) {
      const err = ((await res.json().catch(() => ({}))) as { error?: { code?: string } }).error;
      this.close();
      throw new SignSpeakError(err?.code === 'too_many_waiting' ? 'Many people are signing right now. Try again in a few minutes.' : 'The live session could not start. Try again.', err?.code || '', res.status);
    }
    this.callUrl = new URL(res.headers.get('Location') || '', API).toString();
    if (this.closed) {
      this.hangUp();
      return;
    }
    await pc.setRemoteDescription({ type: 'answer', sdp: await res.text() });
    this.trickle();
  }

  /** Sends the ICE candidates gathered so far as an SDP fragment (RFC 8840). */
  private trickle() {
    const pc = this.pc;
    if (!pc || !this.pending.length) return;
    const byMid = new Map<string, string[]>();
    let done = false;
    for (const c of this.pending.splice(0)) {
      if (!c || !c.candidate) {
        done = true;
        continue;
      }
      const mid = c.sdpMid || '0';
      byMid.set(mid, [...(byMid.get(mid) || []), 'a=' + c.candidate]);
    }
    const lines: string[] = [];
    byMid.forEach((list, mid) => {
      const kind = pc.getTransceivers().find((t) => t.mid === mid)?.receiver.track.kind || 'audio';
      lines.push('m=' + kind + ' 9 UDP/TLS/RTP/SAVPF 0', 'a=mid:' + mid, ...list);
    });
    if (done) lines.push('a=end-of-candidates');
    fetch(this.callUrl, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer ' + this.secret, 'Content-Type': 'application/trickle-ice-sdpfrag' },
      body: lines.join('\r\n') + '\r\n'
    }).catch(() => undefined);
  }

  send(type: string, extra: Record<string, unknown> = {}): boolean {
    if (!this.channel || this.channel.readyState !== 'open') return false;
    this.channel.send(JSON.stringify({ type, event_id: crypto.randomUUID(), ...extra }));
    return true;
  }

  /** Asks the avatar to sign a text. */
  render(text: string): boolean {
    return this.send('slg.render', { text: text.slice(0, 10000) });
  }

  private hangUp() {
    if (!this.callUrl) return;
    fetch(this.callUrl, { method: 'DELETE', headers: { Authorization: 'Bearer ' + this.secret }, keepalive: true }).catch(() => undefined);
    this.callUrl = '';
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.hangUp();
    this.channel?.close();
    this.pc?.close();
    this.pc = null;
  }
}
