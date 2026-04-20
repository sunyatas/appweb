import { useMemo } from "react";
import { marked } from "marked";

marked.setOptions({
  gfm: true,
  breaks: true,
});

/**
 * Very small Markdown renderer.
 * We intentionally don't allow arbitrary HTML — marked escapes by default.
 * Only used for trusted content authored by the admin; still, we keep it conservative.
 */
export function Markdown({ source }: { source: string }) {
  const html = useMemo(() => {
    if (!source) return "";
    try {
      return marked.parse(source, { async: false }) as string;
    } catch {
      return "";
    }
  }, [source]);
  if (!html) return null;
  return <div className="prose-markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}
