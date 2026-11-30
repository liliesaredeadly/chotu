import Image from 'next/image';

/** One optimized local illustration; all speech, figures and controls remain real HTML. */
export function ChotuMascot({
  size = 'medium',
  className = '',
  animated = false,
}: {
  size?: 'small' | 'medium' | 'large';
  className?: string;
  animated?: boolean;
}) {
  return (
    <span
      className={`chotu-mascot mascot-${size} ${animated ? 'mascot-hello' : ''} ${className}`}
      aria-hidden="true"
    >
      <Image src="/chotu-mascot-v1.webp" alt="" width={512} height={512} unoptimized />
    </span>
  );
}
