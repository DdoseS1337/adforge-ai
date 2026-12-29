'use client';

import { Check, Copy } from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { Button } from './controls';
import { useToast } from './toast';

export function CopyButton({
  text,
  children,
  ...props
}: { text: string } & Omit<ComponentProps<typeof Button>, 'onClick'>) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      {...props}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          toast('Браузер не дав скопіювати. Виділи текст і натисни Ctrl+C.', 'error');
        }
      }}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? 'Скопійовано' : children}
    </Button>
  );
}
