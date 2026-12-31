import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Button, ButtonIcon } from "@/components/ui/button";
import { FacebookIcon } from "@/components/ui/FacebookIcon";

import { sharePictureOnFacebook } from "@/lib/facebook";

/** Sends a share card to the shop's Facebook page; see sharePictureOnFacebook. */
export function FacebookPictureButton({
  render,
  filename,
}: {
  /** Draws the card. Called on click, not on render — it is not free. */
  render: () => Promise<Blob>;
  filename: string;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function onClick() {
    setBusy(true);
    setCopied(false);
    setProblem(null);

    try {
      const outcome = await sharePictureOnFacebook(render, filename);
      setCopied(outcome !== "sheet");
      if (outcome === "blocked") setProblem("The browser blocked the Facebook tab.");
    } catch {
      setProblem("Could not copy the picture. Use Share as picture.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button variant="outline" onClick={() => void onClick()} disabled={busy}>
        <ButtonIcon tone="facebook">
          {busy ? <Loader2 className="animate-spin" /> : <FacebookIcon />}
        </ButtonIcon>
        {busy ? "Making the picture…" : copied ? "Copied. Paste with Ctrl+V" : "Share on Facebook"}
      </Button>
      <span role="status" className="text-xs text-destructive empty:hidden">
        {problem}
      </span>
    </div>
  );
}
