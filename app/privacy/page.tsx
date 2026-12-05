import Link from "next/link";

export default function PrivacyPage() {
  return <main className="auth-screen"><article className="auth-card privacy-page">
    <p className="eyebrow">MATCHWORK · PRIVACY</p>
    <h1>How your information is used.</h1>
    <p>Matchwork processes the account details supplied by your Google sign-in and the event, prospect, notes and contact information you choose to enter.</p>
    <h2>Why we process it</h2>
    <p>To authenticate you, save your private workspace, run searches you request, create prospect summaries and prepare editable outreach drafts.</p>
    <h2>External services</h2>
    <p>When you run research, the search terms and source URLs are sent to the configured search provider. When AI summaries are enabled for your selected plan, extracted public webpage text and your event brief may be sent to Google Gemini to produce a concise summary. Do not submit sensitive personal data.</p>
    <h2>Sharing and outreach</h2>
    <p>Your private workspace is not shown to other Matchwork users. Matchwork does not send emails or contact prospects automatically. You choose whether to open an email draft or contact a source yourself.</p>
    <h2>Your choices</h2>
    <p>You can stop using the service by signing out. This prototype does not yet provide a self-service account deletion workflow. Contact the service operator to request access or deletion of account data.</p>
    <p className="research-disclaimer">This is a prototype privacy notice, not a substitute for a reviewed privacy policy or a complete GDPR compliance process before public launch.</p>
    <Link href="/" className="text-link">← Back to Matchwork</Link>
  </article></main>;
}