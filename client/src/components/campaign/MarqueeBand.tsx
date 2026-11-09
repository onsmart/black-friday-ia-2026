type MarqueeBandProps = {
  tone?: "cyan" | "purple";
};

const phrases = [
  "BLACK DA IA • ATÉ 75% OFF",
  "LISTA VIP ABERTA • OFERTAS EXCLUSIVAS",
];

export function MarqueeBand({ tone = "cyan" }: MarqueeBandProps) {
  return (
    <div
      className={`campaign-marquee campaign-marquee--${tone}`}
      role="presentation"
    >
      <p className="sr-only">
        Black da IA: até 75% de desconto. Lista VIP aberta com ofertas
        exclusivas.
      </p>
      <div className="campaign-marquee__track" aria-hidden="true">
        {[...phrases, ...phrases].map((phrase, index) => (
          <span key={`${phrase}-${index}`}>{phrase}</span>
        ))}
      </div>
    </div>
  );
}
