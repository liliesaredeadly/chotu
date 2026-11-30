import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="standalone">
      <span className="eyebrow">CHOTU · 404</span>
      <h1>This page isn’t in the book.</h1>
      <p>यह पेज नहीं मिला।</p>
      <Link className="button primary" href="/">
        Back to your shop · वापस जाएँ
      </Link>
    </main>
  );
}
