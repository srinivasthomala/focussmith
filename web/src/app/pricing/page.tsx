import type { Metadata } from 'next';
import Link from 'next/link';
import { PricingCards } from '@/components/PricingCards';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { isSignedIn } from '@/lib/supabase/user';

export const metadata: Metadata = {
  title: 'Pricing | FocusSmith',
  description: 'FocusSmith is free. Pro gives you more Focus Coach questions and AI summaries for $4.99 a month.',
};

const faqs = [
  {
    q: 'What stays free?',
    a: 'The focus timer, site blocking, the dashboard, one AI summary a day and 5 Focus Coach questions a day. Free is not a trial.',
  },
  {
    q: 'Can I cancel?',
    a: 'Yes, any time from Settings. You keep Pro until the end of the period you paid for, then move back to Free. Your data stays.',
  },
  {
    q: 'Can I get a refund?',
    a: 'If Pro is not for you, email us within 14 days of a payment and we will refund it.',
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
            FocusSmith is free to use. Pro is for people who lean on the Focus Coach and AI summaries every day.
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
