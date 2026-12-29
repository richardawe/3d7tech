import { useEffect, useRef, useState } from 'react';

interface Props {
  apiKey: string;
  heading: string;
  /** curl snippet using the key, shown under it. */
  curl?: string;
}

/**
 * Shows a raw API key once, with a Copy button. React escapes the text, the key is never logged,
 * and data-clarity-mask keeps it out of session recordings if analytics are on.
 */
export default function KeyReveal({ apiKey, heading, curl }: Props) {
  const [copied, setCopied] = useState<'key' | 'curl' | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headRef.current?.focus();
  }, []);

  const copy = async (text: string, what: 'key' | 'curl') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="key-box" data-clarity-mask="true">
      <h3 tabIndex={-1} ref={headRef}>
        {heading}
      </h3>
      <p className="key-warning">
        Save this key now. We keep only a hash of it, so it cannot be shown again.
      </p>
      <div className="key-row">
        <code className="key-value" aria-label="Your API key">
          {apiKey}
        </code>
        <button type="button" className="btn btn--primary" onClick={() => copy(apiKey, 'key')}>
          {copied === 'key' ? 'Copied' : 'Copy key'}
        </button>
      </div>
      {curl && (
        <>
          <div className="code" tabIndex={0} role="region" aria-label="Request using your key">
            <div className="code-head">
              <span>Try it</span>
              <span>curl</span>
            </div>
            <pre>
              <code>{curl}</code>
            </pre>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => copy(curl, 'curl')}>
            {copied === 'curl' ? 'Copied' : 'Copy the curl command'}
          </button>
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {copied ? 'Copied to the clipboard.' : ''}
      </p>
    </div>
  );
}
