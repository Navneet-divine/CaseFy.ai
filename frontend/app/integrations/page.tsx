"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { useRouter, useSearchParams } from "next/navigation";
import { Blocks, Info, Loader2, Plus, Search, ShieldCheck, Unplug } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api";

interface IntegrationCatalogItem {
  id: string;
  name: string;
  description: string;
  category: string;
}

interface ConnectedIntegration {
  provider: string;
  email: string | null;
  createdAt: string;
  updatedAt: string;
}

const INTEGRATIONS: IntegrationCatalogItem[] = [
  {
    id: "gmail",
    name: "Gmail",
    description: "Access, search, and send emails on your behalf with AI assistance.",
    category: "Google Workspace",
  },
];

function GmailLogo() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z"
      />
      <path
        fill="#FBBC05"
        d="M0 5.457v13.909c0 .904.732 1.636 1.636 1.636h3.819V11.73L0 7.636z"
      />
      <path
        fill="#34A853"
        d="M18.545 11.73v9.272h3.819c.904 0 1.636-.732 1.636-1.636V7.636z"
      />
      <path
        fill="#4285F4"
        d="M5.455 11.73V4.64L0 5.457v2.179z"
      />
      <path
        fill="#C5221F"
        d="M18.545 4.64v7.09L24 7.636V5.457z"
      />
    </svg>
  );
}

function IntegrationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchQuery, setSearchQuery] = useState("");
  const [connectedMap, setConnectedMap] = useState<Record<string, ConnectedIntegration>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const handledOAuthParamRef = useRef(false);

  const fetchIntegrations = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await axios.get<{ integrations: ConnectedIntegration[] }>(
        `${API_BASE}/integrations`,
        { withCredentials: true },
      );
      const map: Record<string, ConnectedIntegration> = {};
      for (const item of res.data.integrations || []) {
        map[item.provider] = item;
      }
      setConnectedMap(map);
    } catch (err) {
      console.error("Failed to fetch integrations", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchIntegrations();
  }, [fetchIntegrations]);

  useEffect(() => {
    if (handledOAuthParamRef.current) return;
    const connected = searchParams.get("connected");
    const error = searchParams.get("error");
    if (connected) {
      handledOAuthParamRef.current = true;
      toast.success(`${connected.toUpperCase()} connected successfully!`);
      router.replace("/integrations");
      fetchIntegrations();
    } else if (error) {
      handledOAuthParamRef.current = true;
      toast.error(error);
      router.replace("/integrations");
    }
  }, [searchParams, router, fetchIntegrations]);

  const filteredIntegrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return INTEGRATIONS;
    return INTEGRATIONS.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const handleConnect = async (providerId: string) => {
    if (providerId !== "gmail") return;
    try {
      setBusyProvider(providerId);
      const res = await axios.get<{ url: string }>(
        `${API_BASE}/integrations/google/connect`,
        { withCredentials: true },
      );
      if (res.data?.url) {
        window.location.href = res.data.url;
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to start Gmail connection");
      setBusyProvider(null);
    }
  };

  const handleDisconnect = async (providerId: string) => {
    try {
      setBusyProvider(providerId);
      await axios.delete(`${API_BASE}/integrations/${providerId}`, {
        withCredentials: true,
      });
      setConnectedMap((prev) => {
        const next = { ...prev };
        delete next[providerId];
        return next;
      });
      toast.success("Gmail disconnected");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to disconnect Gmail");
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-background">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
        {/* Header & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
                <Blocks className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Integrations
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Connect and manage your platform integrations
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search integrations..."
              className="pl-9 bg-card border-border"
            />
          </div>
        </div>

        {/* Security Note */}
        <div className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-card/50 px-4 py-3 text-xs text-muted-foreground">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p>
            Google Workspace integrations use <span className="font-medium text-foreground">OAuth 2.0</span> and your tokens are encrypted at rest. Sensitive actions like sending emails will always ask for your approval first.
          </p>
        </div>

        {/* Integrations Grid */}
        {filteredIntegrations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/30 p-10 text-center">
            <p className="text-sm font-medium text-foreground">
              No integrations match &ldquo;{searchQuery}&rdquo;
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Try searching for &ldquo;Gmail&rdquo;.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredIntegrations.map((item) => {
              const connection = connectedMap[item.id];
              const isConnected = Boolean(connection);
              const isBusy = busyProvider === item.id;

              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs hover:border-primary/40 transition-colors gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background shadow-xs">
                        <GmailLogo />
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          isConnected
                            ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20 text-[11px]"
                            : "bg-muted/50 text-muted-foreground border-border text-[11px]"
                        }
                      >
                        {isLoading ? (
                          <span className="flex items-center gap-1">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Checking
                          </span>
                        ) : isConnected ? (
                          <span className="flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            Connected
                          </span>
                        ) : (
                          "Not Connected"
                        )}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-base font-semibold text-foreground">
                        {item.name}
                      </h2>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {item.description}
                      </p>
                      {isConnected && connection.email && (
                        <p className="text-xs font-medium text-emerald-500 pt-1 truncate">
                          Connected as {connection.email}
                        </p>
                      )}
                    </div>
                  </div>

                  {isConnected ? (
                    <Button
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleDisconnect(item.id)}
                      className="w-full justify-center gap-1.5 rounded-xl border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive text-xs font-medium cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Unplug className="w-3.5 h-3.5" />
                      )}
                      <span>{isBusy ? "Disconnecting..." : "Disconnect"}</span>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      disabled={isLoading || isBusy}
                      onClick={() => handleConnect(item.id)}
                      className="w-full justify-center gap-1.5 rounded-xl border-border bg-background hover:bg-muted text-xs font-medium cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>{isBusy ? "Redirecting to Google..." : "Connect Integration"}</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function IntegrationsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center bg-background">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <IntegrationsContent />
    </Suspense>
  );
}
