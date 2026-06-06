import { useState, useEffect } from 'react';

const MESSAGES = [
  'This may take a minute...',
  'Grab your popcorn...',
  'Reading the design DNA...',
  'Teaching Claude your style...',
  'Decoding the vibe...',
  'Absorbing the aesthetic...',
  'Building your system...',
  'Extracting the essence...',
  'Translating the taste...',
];

type Phase = 'typing-in' | 'displayed' | 'typing-out';

export function TypingMessage() {
  const [displayedText, setDisplayedText] = useState('');
  const [messageIndex, setMessageIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('typing-in');
  const [charIndex, setCharIndex] = useState(0);

  const currentMessage = MESSAGES[messageIndex];

  useEffect(() => {
    if (phase === 'typing-in') {
      // Typing in from left to right
      if (charIndex < currentMessage.length) {
        const timeout = setTimeout(() => {
          setDisplayedText(currentMessage.slice(0, charIndex + 1));
          setCharIndex((prev) => prev + 1);
        }, 40);
        return () => clearTimeout(timeout);
      } else {
        // Finished typing in, move to displayed phase
        setPhase('displayed');
      }
    } else if (phase === 'displayed') {
      // Message fully displayed, wait before typing out
      const timeout = setTimeout(() => {
        setPhase('typing-out');
        setCharIndex(currentMessage.length);
      }, 4000);
      return () => clearTimeout(timeout);
    } else if (phase === 'typing-out') {
      // Typing out from right to left
      if (charIndex > 0) {
        const timeout = setTimeout(() => {
          setDisplayedText(currentMessage.slice(0, charIndex - 1));
          setCharIndex((prev) => prev - 1);
        }, 40);
        return () => clearTimeout(timeout);
      } else {
        // Finished typing out, move to next message
        setMessageIndex((prev) => (prev + 1) % MESSAGES.length);
        setPhase('typing-in');
        setCharIndex(0);
      }
    }
  }, [charIndex, phase, currentMessage]);

  const showCursor = phase === 'typing-in' || phase === 'typing-out';

  return (
    <p className="text-xs font-normal tracking-tight text-gray-500 h-4">
      {displayedText}
      {showCursor && <span className="animate-pulse">|</span>}
    </p>
  );
}
