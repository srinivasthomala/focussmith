import type { Metadata } from 'next';
import Link from 'next/link';
import { PricingCards } from '@/components/PricingCards';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { isSignedIn } from '@/lib/supabase/user';

export const metadata: Metadata = {
  title: 'Pricing | FocusSmith',
  description:
    'FocusSmith is free. Pro adds your full focus history, more Focus Coach questions and more daily summaries for $4.99 a month.',
  alternates: { canonical: '/pricing' },
};

const faqs = [
  {
    q: 'What do I get for free?',
    a: 'The focus timer, site blocking, your last 7 days of focus history, one daily summary and 5 Focus Coach questions a day. There is no time limit, so you can stay on Free as long as you like.',
  },
  {
    q: 'Can I cancel?',
    a: 'Yes, any time from Settings. You keep Pro until the end of the period you paid for, then move back to Free. Your data stays.',
  },
  {
    q: 'Who handles the payment?',
    a: 'Payments are processed by Dodo Payments, our merchant of record, which also handles sales tax. We never see your card details.',
  },
];

export default async function Pricing() {
  const signedIn = await isSignedIn();
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="mb-12 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Simple pricing</h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-muted-foreground">
            FocusSmith is free to use. Pro is for people who want to see their focus over months, and lean on the Focus
            Coach and daily summaries every day.
          </p>
        </div>

        <PricingCards signedIn={signedIn} />

        <div className="mx-auto mt-20 max-w-2xl">
          <h2 className="mb-6 text-2xl font-semibold">Questions</h2>
          <dl className="space-y-6">
            {faqs.map((f) => (
              <div key={f.q}>
                <dt className="font-semibold">{f.q}</dt>
                <dd className="mt-1 text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-10 text-sm text-muted-foreground">
            See the <Link href="/terms" className="text-primary hover:underline">Terms</Link> for the full details.
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
