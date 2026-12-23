"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import {
  FileText,
  LayoutDashboard,
  Upload,
  Files,
  MessageSquare,
  Clock,
  LogOut,
  Bot,
  Settings,
  Globe,
  HelpCircle,
  MoreVertical,
  MoreHorizontal,
  Pencil,
  Trash2,
  Pin,
  PinOff,
  ChevronRight,
  ChevronDown,
  Blocks,
} from "lucide-react";

import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sidebar as ShadcnSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api";

function SlidingTitle({ text }: { text: string }) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const textRef = React.useRef<HTMLSpanElement>(null);
  const [overflowPx, setOverflowPx] = React.useState(0);
  const [isHovered, setIsHovered] = React.useState(false);

  const handleMouseEnter = () => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (container && textEl) {
      const diff = textEl.scrollWidth - container.clientWidth;
      setOverflowPx(diff > 2 ? diff + 6 : 0);
    }
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  const shouldSlide = isHovered && overflowPx > 0;

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="w-full overflow-hidden whitespace-nowrap"
    >
      <span
        ref={textRef}
        className={shouldSlide ? "inline-block whitespace-nowrap" : "block truncate"}
        style={{
          transform: shouldSlide ? `translateX(-${overflowPx}px)` : "translateX(0px)",
          transition: shouldSlide
            ? `transform ${Math.max(1.2, overflowPx / 45)}s linear 0.15s`
            : "transform 0.25s ease-out",
        }}
      >
        {text}
      </span>
    </div>
  );
}

const NAV_ITEMS = [
  {
    name: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    matchSubpaths: true,
  },
  {
    name: "AI Chatbot",
    href: "/chatbot",
    icon: Bot,
    matchSubpaths: false,
  },
  {
    name: "Upload Case",
    href: "/upload",
    icon: Upload,
    matchSubpaths: true,
  },
  {
    name: "All Evidence",
    href: "/evidence",
    icon: Files,
    matchSubpaths: true,
  },
  {
    name: "Ask LLM",
    href: "/chat",
    icon: MessageSquare,
    matchSubpaths: false,
  },
];

export function AppSidebar(props: React.ComponentProps<typeof ShadcnSidebar>) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout, conversations, fetchConversations, setConversations, isHistoryOpen, setIsHistoryOpen } = useApp();
  const { user, logout: authLogout } = useAuth();
  const { isMobile } = useSidebar();
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [currentChatId, setCurrentChatId] = React.useState<string | null>(null);
  const [renameTarget, setRenameTarget] = React.useState<{ id: string; title: string } | null>(null);
  const [renameInput, setRenameInput] = React.useState("");
  const [isRenaming, setIsRenaming] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [isScrolling, setIsScrolling] = React.useState(false);
  const scrollTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSidebarScroll = React.useCallback(() => {
    setIsScrolling(true);
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = setTimeout(() => {
      setIsScrolling(false);
    }, 900);
  }, []);

  React.useEffect(() => {
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    fetchConversations();
    const handleChatUpdated = () => fetchConversations(true);
    window.addEventListener("chat-updated", handleChatUpdated);
    return () => window.removeEventListener("chat-updated", handleChatUpdated);
  }, [fetchConversations]);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setCurrentChatId(params.get("id"));
    }
  }, [pathname]);

  const displayName = user?.fullName || "Navneet Kushwaha";

  const handleOpenRename = (conv: { id: string; title: string }) => {
    setRenameTarget(conv);
    setRenameInput(conv.title || "");
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const trimmed = renameInput.trim();
    if (!trimmed) {
      toast.error("Title cannot be empty");
      return;
    }

    try {
      setIsRenaming(true);
      await axios.patch(
        `${API_URL}/chat/conversations/${renameTarget.id}`,
        { title: trimmed },
        { withCredentials: true }
      );
      setConversations((prev) =>
        prev.map((c) => (c.id === renameTarget.id ? { ...c, title: trimmed } : c))
      );
      toast.success("Conversation renamed");
      setRenameTarget(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to rename conversation");
    } finally {
      setIsRenaming(false);
    }
  };

  const handleTogglePin = async (conv: { id: string; isPinned?: boolean }) => {
    const nextPinned = !conv.isPinned;
    try {
      await axios.patch(
        `${API_URL}/chat/conversations/${conv.id}/pin`,
        { isPinned: nextPinned },
        { withCredentials: true }
      );
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === conv.id ? { ...c, isPinned: nextPinned } : c
        );
        return updated.sort((a, b) => {
          const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
          if (pinDiff !== 0) return pinDiff;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        });
      });
      toast.success(nextPinned ? "Conversation pinned" : "Conversation unpinned");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update pin status");
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      setDeletingId(convId);
      await axios.delete(`${API_URL}/chat/conversations/${convId}`, {
        withCredentials: true,
      });
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      toast.success("Conversation deleted");

      const isViewingDeleted =
        pathname === `/chatbot/${convId}` ||
        (pathname === "/chatbot" && currentChatId === convId);
      if (isViewingDeleted) {
        router.push("/chatbot");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to delete conversation");
    } finally {
      setDeletingId(null);
    }
  };

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      await axios.post(
        `${API_URL}/users/logout`,
        {},
        { withCredentials: true }
      );
    } catch (err) {
      console.error("Logout failed", err);
    } finally {
      authLogout();
      logout();
      setIsLoggingOut(false);
      window.location.replace("/login");
    }
  };

  return (
    <ShadcnSidebar collapsible="icon" {...props}>
      {/* Header / Logo - aligned with h-14 top navbar */}
      <SidebarHeader className="h-14 shrink-0 border-b border-border flex flex-col justify-center px-3 py-0 gap-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="h-10 group-data-[collapsible=icon]:p-0 data-[state=open]:bg-sidebar-accent">
              <Link href="/dashboard" className="flex items-center gap-3">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
                  <FileText className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="truncate font-bold text-sidebar-foreground">Casefy.ai</span>
                  <span className="truncate text-xs text-muted-foreground">Legal AI Platform</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      {/* Navigation Content */}
      <SidebarContent
        onScroll={handleSidebarScroll}
        className={`scrollbar-auto-hide ${isScrolling ? "is-scrolling" : ""}`}
      >
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs uppercase tracking-wider text-muted-foreground group-data-[collapsible=icon]:hidden">
            Platform
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map((item) => {
                const matchSub = item.matchSubpaths !== false;
                const isActive =
                  pathname === item.href ||
                  (matchSub && pathname.startsWith(item.href + "/"));
                const Icon = item.icon;

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.name}
                      className="transition-colors"
                    >
                      <Link href={item.href}>
                        <Icon className="size-4" />
                        <span>{item.name}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}

              {/* Collapsible History Section matching reference */}
              <Collapsible
                open={isHistoryOpen}
                onOpenChange={setIsHistoryOpen}
                className="group/collapsible"
              >
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip="History"
                      className="w-full justify-between group-data-[collapsible=icon]:justify-center hover:bg-sidebar-accent/60 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <Clock className="size-4 text-muted-foreground" />
                        <span className="font-medium text-sm group-data-[collapsible=icon]:hidden">
                          History
                        </span>
                      </div>
                      <ChevronDown className="size-3.5 text-muted-foreground transition-transform duration-200 group-data-[state=open]/collapsible:rotate-180 group-data-[collapsible=icon]:hidden" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>

                  <CollapsibleContent>
                    <SidebarMenuSub className="border-sidebar-border/60 ml-3.5 mr-0 pl-2.5 pr-0">
                      {conversations.length === 0 ? (
                        <SidebarMenuSubItem>
                          <span className="text-xs text-muted-foreground/60 px-2 py-1.5 block">
                            No previous chats
                          </span>
                        </SidebarMenuSubItem>
                      ) : (
                        (() => {
                          const pinnedConversations = conversations.filter((c) => c.isPinned);
                          const recentConversations = conversations.filter((c) => !c.isPinned);

                          const renderConversationItem = (conv: (typeof conversations)[number]) => {
                            const isConvActive =
                              pathname === `/chatbot/${conv.id}` ||
                              (pathname === "/chatbot" && currentChatId === conv.id);

                            return (
                              <SidebarMenuSubItem key={conv.id} className="group/item relative flex items-center">
                                <SidebarMenuSubButton
                                  asChild
                                  isActive={isConvActive}
                                  className="w-full pr-7 text-xs font-normal hover:text-foreground transition-colors"
                                >
                                  <Link
                                    href={`/chatbot/${conv.id}`}
                                    title={conv.title}
                                    className="w-full overflow-hidden flex items-center gap-1.5"
                                  >
                                    {conv.isPinned && (
                                      <Pin className="size-3 shrink-0 text-primary" />
                                    )}
                                    <SlidingTitle text={conv.title || "Untitled Chat"} />
                                  </Link>
                                </SidebarMenuSubButton>

                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      aria-label="Conversation options"
                                      onClick={(e) => e.stopPropagation()}
                                      className="absolute right-1 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-sm text-muted-foreground opacity-70 transition-colors hover:bg-sidebar-accent hover:text-foreground hover:opacity-100 data-[state=open]:opacity-100"
                                    >
                                      <MoreHorizontal className="size-3.5" />
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent
                                    side={isMobile ? "bottom" : "right"}
                                    align="start"
                                    className="w-40 rounded-lg shadow-lg"
                                  >
                                    <DropdownMenuItem
                                      onClick={() => handleTogglePin(conv)}
                                      className="cursor-pointer gap-2 text-xs"
                                    >
                                      {conv.isPinned ? (
                                        <>
                                          <PinOff className="size-3.5" />
                                          <span>Unpin</span>
                                        </>
                                      ) : (
                                        <>
                                          <Pin className="size-3.5" />
                                          <span>Pin</span>
                                        </>
                                      )}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() =>
                                        handleOpenRename({
                                          id: conv.id,
                                          title: conv.title || "Untitled Chat",
                                        })
                                      }
                                      className="cursor-pointer gap-2 text-xs"
                                    >
                                      <Pencil className="size-3.5" />
                                      <span>Rename</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      disabled={deletingId === conv.id}
                                      onClick={() => handleDeleteConversation(conv.id)}
                                      className="cursor-pointer gap-2 text-xs text-destructive focus:bg-destructive/10 focus:text-destructive"
                                    >
                                      <Trash2 className="size-3.5" />
                                      <span>
                                        {deletingId === conv.id ? "Deleting..." : "Delete"}
                                      </span>
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </SidebarMenuSubItem>
                            );
                          };

                          return (
                            <>
                              {pinnedConversations.length > 0 && (
                                <>
                                  <li className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                                    Pinned Chats
                                  </li>
                                  {pinnedConversations.map(renderConversationItem)}
                                </>
                              )}
                              {recentConversations.length > 0 && (
                                <>
                                  {pinnedConversations.length > 0 && (
                                    <li className="px-2 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                                      Recent
                                    </li>
                                  )}
                                  {recentConversations.map(renderConversationItem)}
                                </>
                              )}
                            </>
                          );
                        })()
                      )}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* Integrations Shortcut (above user footer & its top border) */}
      <div className="border-t border-border px-2 py-1.5">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              isActive={pathname === "/integrations" || pathname.startsWith("/integrations/")}
              tooltip="Integrations"
              className="hover:bg-sidebar-accent/70 transition-colors"
            >
              <Link href="/integrations">
                <Blocks className="size-4" />
                <span className="group-data-[collapsible=icon]:hidden">Integrations</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </div>

      {/* Footer with User Menu Popup */}
      <SidebarFooter className="border-t border-border p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  tooltip={displayName}
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground hover:bg-sidebar-accent/70 transition-colors"
                >
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={displayName}
                      className="aspect-square size-8 rounded-full object-cover shadow-xs border border-border"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex aspect-square size-8 items-center justify-center rounded-full bg-gradient-to-tr from-emerald-400 to-lime-300 text-zinc-950 font-bold shadow-xs">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                    <span className="truncate font-semibold text-sidebar-foreground">
                      {displayName}
                    </span>
                    <span className="truncate text-xs text-emerald-500 font-medium">
                      Free
                    </span>
                  </div>
                  <MoreVertical className="ml-auto size-4 text-muted-foreground group-data-[collapsible=icon]:hidden" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                className="w-56 rounded-xl border-border bg-card p-1.5 shadow-xl text-card-foreground"
                side={isMobile ? "bottom" : "right"}
                align="end"
                sideOffset={8}
              >
                <DropdownMenuGroup>
                  <DropdownMenuItem className="flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg cursor-pointer">
                    <Settings className="size-4 text-muted-foreground" />
                    <span>Settings</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem className="flex items-center justify-between px-3 py-2 text-sm rounded-lg cursor-pointer">
                    <div className="flex items-center gap-2.5">
                      <Globe className="size-4 text-muted-foreground" />
                      <span>Language</span>
                    </div>
                    <ChevronRight className="size-3.5 text-muted-foreground" />
                  </DropdownMenuItem>

                  <DropdownMenuItem className="flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg cursor-pointer">
                    <HelpCircle className="size-4 text-muted-foreground" />
                    <span>Get Help</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator className="my-1 border-border/60" />

                <DropdownMenuItem
                  onClick={handleLogout}
                  className="flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg cursor-pointer text-red-500 hover:text-red-600 focus:text-red-600 focus:bg-red-500/10"
                >
                  <LogOut className="size-4 text-red-500" />
                  <span>{isLoggingOut ? "Logging out..." : "Log out"}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      {/* Collapsible Rail Handle */}
      <SidebarRail />

      {/* Rename Conversation Dialog */}
      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[400px]">
          <form onSubmit={handleRenameSubmit}>
            <DialogHeader>
              <DialogTitle>Rename Conversation</DialogTitle>
              <DialogDescription>
                Enter a new title for this chat session.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                placeholder="Conversation title"
                autoFocus
                disabled={isRenaming}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenameTarget(null)}
                disabled={isRenaming}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isRenaming || !renameInput.trim()}>
                {isRenaming ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </ShadcnSidebar>
  );
}

// Backward compatibility export
export const Sidebar = AppSidebar;
