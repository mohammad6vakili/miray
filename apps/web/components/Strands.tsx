export function Strands({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1600 520"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      aria-hidden
    >
      {Array.from({ length: 17 }, (_, i) => (
        <path
          key={i}
          d={`M-50 ${82 + i * 13} C200 ${-175 + i * 24} 36 ${480 - i * 15} 464 ${462 + i * 8} S1080 ${330 + i * 12} 1288 ${350 + i * 9} C1580 ${320 + i * 7} 1320 ${35 + i * 14} 1650 ${72 + i * 5}`}
        />
      ))}
    </svg>
  )
}
