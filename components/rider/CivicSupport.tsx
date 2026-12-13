"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Phone } from "lucide-react";
import { BigButton } from "@/components/BigButton";
import { carbonSources } from "@/lib/services/carbon-methodology";
import { emergencyContact, stationAssistanceContact } from "@/lib/services/civic-contacts";
import { officialCorridor } from "@/lib/services/map-gateway";
import { recordId } from "@/lib/services/store";

export function SafetyContacts() {
  return <section className="panel stack" aria-labelledby="emergency-contacts">
    <h2 id="emergency-contacts">Safety and station assistance</h2>
    <p>These shortcuts open your phone’s dialler. For wheelchair or escort help, call Handicare or speak with your station control room.</p>
    <div className="button-row">
      <BigButton href={`tel:${emergencyContact.phone}`} icon={<Phone size={17} aria-hidden="true" />}>Emergency · {emergencyContact.phone}</BigButton>
      <BigButton href={`tel:+91${stationAssistanceContact.phone}`} variant="secondary" icon={<Phone size={17} aria-hidden="true" />}>
        Handicare · {stationAssistanceContact.phone}</BigButton>
    </div>
    <small className="button-row"><a href={emergencyContact.source} target="_blank" rel="noreferrer">Emergency services reference</a>
      <a href={stationAssistanceContact.source} target="_blank" rel="noreferrer">UPMRC Annual Report 2024–25</a></small>
  </section>;
}

export function CivicTrust() {
  return <section className="panel stack" aria-labelledby="civic-trust-title">
    <h2 id="civic-trust-title">About Suryakranti</h2>
    <p>Suryakranti is an independent project for planning affordable, accessible, lower-carbon journeys in Lucknow.</p>
    <details><summary>Where the information comes from</summary><p>The Red Line uses published operator references and OpenStreetMap geometry. Street directions, fares and carbon savings are estimates. Station accessibility and charging information show a source or an unavailable state.</p>
      <p className="button-row"><a href={officialCorridor} target="_blank" rel="noreferrer">UPMRC Annual Report 2024–25</a>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></p></details>
    <details><summary>What a receipt means</summary><p>On-device receipts record travel estimates. The hosted verifier can review trip evidence. The emissions estimate compares a baseline with project electricity and leakage. Certified credits require independent validation and issuance under the applicable program.</p>
      <p className="button-row"><a href={carbonSources.unfccc} target="_blank" rel="noreferrer">UNFCCC ACM0016</a>
        <a href={carbonSources.modalShift} target="_blank" rel="noreferrer">UNFCCC TOOL18</a>
        <a href={carbonSources.bee} target="_blank" rel="noreferrer">BEE compliance procedure</a></p></details>
    <details><summary>Service availability and privacy</summary><p>A saved assistance pass stays on this device. Payment estimates cannot transfer money. Street tiles and live provider feeds need a connection. Location, microphone and cloud assistance have separate controls.</p>
      <Link href="/notice">Privacy notice</Link></details>
    <details><summary>What’s new and what’s next</summary><p>Find nearby stations and services from Home or compare Metro and first- and last-mile options in the journey planner. Live operator integrations and server-side rewards depend on approved providers and verified data.</p></details>
  </section>;
}

const feedbackTopics = ["Technical issue", "Station information", "Accessibility", "Trip calculation", "Wallet", "Suggestion"] as const;
type FeedbackEntry = { id: string; topic: string; note: string };
const feedbackKey = "suryakranti.feedback-drafts";

export function CivicFeedback({ supportEmail }: { supportEmail?: string }) {
  const [notes, setNotes] = useState<FeedbackEntry[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState(false);

  function openHistory(open: boolean) {
    if (!open) return;
    try {
      const value: unknown = JSON.parse(sessionStorage.getItem(feedbackKey) ?? "[]");
      if (Array.isArray(value)) setNotes(value);
    } catch { /* A private browsing session may disable storage. */ }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const topic = feedbackTopics.find((item) => item === data.get("topic"));
    const note = String(data.get("note") ?? "").trim();
    setStatus("");
    setError(false);
    if (!topic || note.length < 12 || note.length > 600) {
      setError(true); setStatus("Choose a topic and enter 12 to 600 characters."); return;
    }
    try {
      const existing = JSON.parse(sessionStorage.getItem(feedbackKey) ?? "[]") as FeedbackEntry[];
      if (existing.some((entry) => entry.topic === topic && entry.note === note)) {
        setError(true); setStatus("You already saved that note in this tab."); return;
      }
      if (existing.length >= 5) { setError(true); setStatus("You can keep up to five notes in this tab. Clear notes to make room."); return; }
      const entry = { id: recordId("NOTE"), topic, note };
      const next = [entry, ...existing];
      sessionStorage.setItem(feedbackKey, JSON.stringify(next));
      setNotes(next);
      setStatus(`Saved in this tab as ${entry.id}.`);
      form.reset();
    } catch { setError(true); setStatus("This browser couldn’t save the note."); }
  }

  return <section id="grievance" className="panel stack" aria-labelledby="feedback-title">
    <h2 id="feedback-title">Feedback and trip concerns</h2>
    <p>You can prepare a note here. Notes stay in this tab until you choose to share them. Leave out ticket codes, contact details and private information.</p>
    {supportEmail && <a href={`mailto:${supportEmail}`}>Email Suryakranti support</a>}
    <form className="stack-tight" onSubmit={save}>
      <label className="field">Topic<select name="topic">{feedbackTopics.map((topic) => <option key={topic}>{topic}</option>)}</select></label>
      <label className="field">What happened?<textarea name="note" required minLength={12} maxLength={600} rows={4} /></label>
      <BigButton type="submit" variant="secondary">Save note in this tab</BigButton>
    </form>
    {status && <p role={error ? "alert" : "status"}>{status}</p>}
    <details onToggle={(event) => openHistory(event.currentTarget.open)}><summary>Notes saved in this tab</summary>
      {notes.length ? <ul className="native-list">{notes.map(({ id, topic, note }) => <li key={id}><strong>{topic}</strong> · <code>{id}</code><p>{note}</p>
        {supportEmail && <a href={`mailto:${supportEmail}?subject=${encodeURIComponent(`Suryakranti · ${topic} · ${id}`)}&body=${encodeURIComponent(note)}`}>Open as an email draft</a>}
      </li>)}</ul>
        : <p>There are no saved notes in this tab.</p>}
      {notes.length > 0 && <BigButton variant="quiet" onClick={() => {
        try { sessionStorage.removeItem(feedbackKey); setNotes([]); setError(false); setStatus("Notes cleared."); }
        catch { setError(true); setStatus("This browser couldn’t clear the notes."); }
      }}>Clear notes</BigButton>}
    </details>
  </section>;
}
