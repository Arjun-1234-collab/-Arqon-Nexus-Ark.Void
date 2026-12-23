import { MODEL_CATALOG } from '../data/catalog';

export function HelpScreen() {
  return (
    <div className="mx-auto max-w-[1240px] space-y-12 pb-16">
      <div className="border-b border-[var(--ark-border)] pb-8">
        <p className="ark-eyebrow mb-3">Platform Reference</p>
        <h1 className="font-display text-[clamp(2rem,3.6vw,3rem)] font-medium tracking-[-0.03em] text-[var(--ark-text)]">
          Documentation &amp; Registry
        </h1>
        <p className="mt-3 text-[15px] text-[var(--ark-text-secondary)]">
          Transparent overview of ARK.VOID architecture, model availability, and authentication boundaries.
        </p>
      </div>

      <section className="overflow-x-auto border-b border-[var(--ark-border)] pb-8">
        <div className="ark-eyebrow mb-6">Model Provider Registry</div>
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--ark-border)] text-[var(--ark-text-muted)]">
              <th className="py-3 pr-6 font-medium uppercase tracking-[0.08em]">Model</th>
              <th className="py-3 pr-6 font-medium uppercase tracking-[0.08em]">Capabilities</th>
              <th className="py-3 pr-6 font-medium uppercase tracking-[0.08em]">Availability</th>
              <th className="py-3 font-medium uppercase tracking-[0.08em]">Limitations</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ark-border)]">
            {MODEL_CATALOG.map((model) => (
              <tr key={model.id}>
                <td className="py-5 pr-6 align-top">
                  <div className="font-display text-sm font-medium text-[var(--ark-text)]">{model.name}</div>
                  <div className="mt-0.5 font-mono-data text-[11px] text-[var(--ark-text-muted)]">{model.id}</div>
                </td>
                <td className="py-5 pr-6 align-top leading-relaxed text-[var(--ark-text-secondary)]">
                  {model.capability}
                </td>
                <td className="py-5 pr-6 align-top whitespace-nowrap">
                  <span className={model.availableByDefault ? 'text-[var(--ark-accent)]' : 'text-[var(--ark-text-muted)]'}>
                    {model.availableByDefault ? 'Available now' : 'Billing-enabled key'}
                  </span>
                </td>
                <td className="py-5 align-top leading-relaxed text-[var(--ark-text-secondary)]">
                  {model.limitations}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <div className="space-y-3 border-l border-[var(--ark-border-strong)] pl-6">
          <span className="ark-eyebrow">Architecture</span>
          <h3 className="font-display text-xl font-medium text-[var(--ark-text)]">
            Unified Platform Shell
          </h3>
          <p className="text-[14.5px] leading-[1.75] text-[var(--ark-text-secondary)]">
            All capability studios share one floating spatial shell, one physical material engine, and one Express backend gateway forwarding authenticated AI operations without exposing credentials to the browser.
          </p>
        </div>

        <div className="space-y-3 border-l border-[var(--ark-border-strong)] pl-6">
          <span className="ark-eyebrow">Persistence</span>
          <h3 className="font-display text-xl font-medium text-[var(--ark-text)]">
            Authentication &amp; Sync
          </h3>
          <p className="text-[14.5px] leading-[1.75] text-[var(--ark-text-secondary)]">
            Google Sign-In syncs profiles, material preferences, conversations, projects, and memories to owner-isolated Firestore paths. To enable Email/Password accounts, activate the Email provider inside Firebase Console &gt; Authentication &gt; Sign-in method.
          </p>
        </div>
      </section>
    </div>
  );
}
