"use client";

import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, Download, ExternalLink, Eye, FileText, Presentation } from "lucide-react";

interface CodeBlockProps {
  language: string;
  value: string;
}

export function CodeBlock({ language, value }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative my-4 rounded-xl overflow-hidden border border-border bg-[#18181b] text-[#f4f4f5] shadow-md">
      {/* Code Header */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-[#27272a] text-xs font-mono text-zinc-400 border-b border-zinc-700/50">
        <span>{language || "code"}</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 hover:text-zinc-200 transition-colors py-0.5 px-2 rounded hover:bg-zinc-700/40"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400 text-xs">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span className="text-xs">Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Code Body */}
      <div className="p-4 overflow-x-auto text-[13px] font-mono leading-relaxed selection:bg-primary/30">
        <pre className="!bg-transparent !p-0 !m-0">
          <code>{value}</code>
        </pre>
      </div>
    </div>
  );
}

export interface PreviewDocument {
  url: string;
  title: string;
  type: "pdf" | "pptx";
}

export function MarkdownRenderer({
  content,
  onPreviewDocument,
}: {
  content: string;
  onPreviewDocument?: (doc: PreviewDocument) => void;
}) {
  return (
    <div className="markdown-content text-sm leading-relaxed space-y-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ node, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || "");
            const isInline = !match && !String(children).includes("\n");

            if (isInline) {
              return (
                <code
                  className="bg-muted px-1.5 py-0.5 rounded text-[12px] font-mono font-medium text-primary border border-border/50"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            const rawCode = String(children).replace(/\n$/, "");
            return (
              <CodeBlock
                language={match ? match[1] : ""}
                value={rawCode}
              />
            );
          },
          h1: ({ children }) => (
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-foreground mt-6 mb-3 border-b border-border/50 pb-2">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground mt-5 mb-2.5 flex items-center gap-2">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base md:text-lg font-semibold text-foreground mt-4 mb-2">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-sm font-semibold text-foreground mt-3 mb-1">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="leading-relaxed mb-3 last:mb-0 text-foreground/90">
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 my-2.5 space-y-1.5 marker:text-primary">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 my-2.5 space-y-1.5 marker:font-semibold marker:text-muted-foreground">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="leading-relaxed text-foreground/90">{children}</li>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-primary/60 pl-4 py-1.5 my-3 italic text-muted-foreground bg-muted/30 rounded-r-lg">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-5 border-border" />,
          table: ({ children }) => (
            <div className="overflow-x-auto my-4 rounded-xl border border-border shadow-sm">
              <table className="min-w-full divide-y divide-border text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-muted/70 text-foreground font-semibold">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-border/60 bg-card/40">
              {children}
            </tbody>
          ),
          th: ({ children }) => (
            <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-2.5 text-sm text-foreground/90 align-top">
              {children}
            </td>
          ),
          a: ({ href, children }) => {
            const isPdf =
              typeof href === "string" &&
              (/\.pdf(\?.*)?$/i.test(href) || /public_id=[^&]*\.pdf/i.test(href));
            const isPptx =
              typeof href === "string" &&
              (/\.pptx(\?.*)?$/i.test(href) || /public_id=[^&]*\.pptx/i.test(href));
            if ((isPdf || isPptx) && href) {
              const ext = isPptx ? "pptx" : "pdf";
              const fallbackLabel = isPptx ? "Generated Presentation.pptx" : "Generated Document.pdf";
              const labelText =
                typeof children === "string"
                  ? children
                  : Array.isArray(children)
                  ? children.map((c) => (typeof c === "string" ? c : "")).join("") || fallbackLabel
                  : fallbackLabel;

              const handleFileDownload = async (e: React.MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  const res = await fetch(href);
                  if (!res.ok) throw new Error(`HTTP ${res.status}`);
                  const blob = await res.blob();
                  if (blob.size === 0) throw new Error("Empty file");
                  const blobUrl = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = blobUrl;
                  const safeSlug = labelText
                    .replace(/^download\s+/i, "")
                    .replace(/\s*\((pdf|pptx?)\)\s*$/i, "")
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-|-$/g, "")
                    .slice(0, 45);
                  a.download = `${safeSlug || (isPptx ? "presentation" : "document")}.${ext}`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(blobUrl);
                } catch {
                  window.open(href, "_blank", "noopener,noreferrer");
                }
              };

              return (
                <span className="my-3 flex flex-col gap-2.5 rounded-xl border border-border bg-card/80 px-3.5 py-3 shadow-xs [overflow-wrap:normal] break-normal">
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                      {isPptx ? (
                        <Presentation className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block truncate text-xs font-semibold text-foreground">
                        {labelText}
                      </span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {isPptx ? "PowerPoint Presentation (.pptx)" : "PDF Document"}
                      </span>
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {onPreviewDocument && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewDocument({
                            url: href,
                            title: labelText,
                            type: isPptx ? "pptx" : "pdf",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Open preview panel"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Preview</span>
                      </button>
                    )}
                    <a
                      href={
                        isPptx
                          ? `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(href)}`
                          : href
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted transition-colors"
                      title={isPptx ? "Open live presentation link" : "Open live PDF link"}
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Live Link</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleFileDownload}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </button>
                  </span>
                </span>
              );
            }

            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-medium underline underline-offset-4 hover:text-primary/80 transition-colors"
              >
                {children}
              </a>
            );
          },
          img: ({ src, alt }) => {
            if (!src || typeof src !== "string") return null;

            const handleDownload = async (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                const res = await fetch(src);
                const blob = await res.blob();
                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = blobUrl;
                const safeName = (alt || "casefy-image")
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, "")
                  .slice(0, 40);
                a.download = `${safeName || "casefy-image"}.png`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(blobUrl);
              } catch {
                window.open(src, "_blank", "noopener,noreferrer");
              }
            };

            return (
              <span className="group/img relative inline-block my-3 max-w-full">
                <img
                  src={src}
                  alt={alt || "Image"}
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  className="rounded-xl max-h-72 w-auto max-w-full object-cover border border-border shadow-sm bg-muted/30"
                />
                <button
                  type="button"
                  onClick={handleDownload}
                  title="Download image"
                  className="absolute top-2 right-2 flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-black/85 group-hover/img:opacity-100 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Download</span>
                </button>
              </span>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
