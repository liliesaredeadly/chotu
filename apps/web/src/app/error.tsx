'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="standalone">
      <span className="eyebrow">CHOTU</span>
      <h1>We couldn’t open your shop.</h1>
      <p>दुकान का पेज नहीं खुल पाया। दोबारा कोशिश करें।</p>
      <button className="button primary" onClick={reset}>
        Try again · फिर कोशिश करें
      </button>
    </main>
  );
}
