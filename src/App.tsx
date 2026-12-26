import { useState } from "react";
import {
  Activity,
  BarChart3,
  Bot,
  CheckSquare,
  FlaskConical,
  LayoutDashboard,
  Megaphone,
  Menu,
  Store,
  Users,
  X,
} from "lucide-react";
import { AgentActivityView } from "./components/AgentActivityView.tsx";
import { AgentView } from "./components/AgentView.tsx";
import { ApprovalCenterView } from "./components/ApprovalCenterView.tsx";
import { CampaignPlannerView } from "./components/CampaignPlannerView.tsx";
import { MerchantsView } from "./components/MerchantsView.tsx";
import { OverviewView } from "./components/OverviewView.tsx";
import { SalesAnalyticsView } from "./components/SalesAnalyticsView.tsx";
import { SegmentsView } from "./components/SegmentsView.tsx";
import { TestScenariosView } from "./components/TestScenariosView.tsx";

type NavKey =
  | "overview"
  | "agent"
  | "merchants"
  | "segments"
  | "analytics"
  | "planner"
  | "approvals"
  | "activity"
  | "scenarios";

const NAV_ITEMS: Array<{ key: NavKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "agent", label: "AI Growth Agent", icon: Bot },
  { key: "merchants", label: "Merchants", icon: Store },
  { key: "segments", label: "Customer Segments", icon: Users },
  { key: "analytics", label: "Sales Analytics", icon: BarChart3 },
  { key: "planner", label: "Campaign Planner", icon: Megaphone },
  { key: "approvals", label: "Approval Center", icon: CheckSquare },
  { key: "activity", label: "Agent Activity", icon: Activity },
  { key: "scenarios", label: "Test Scenarios", icon: FlaskConical },
];

export default function App() {
  const [active, setActive] = useState<NavKey>("overview");
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentItem = NAV_ITEMS.find((i) => i.key === active) ?? NAV_ITEMS[0];

  function selectNav(key: string) {
    setActive(key as NavKey);
    setMobileOpen(false);
  }

  return (
    <div className="min-h-screen flex bg-[#F5F7FA] text-[#0F172A]">
      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/40 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Navy Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#0B1F3A] text-slate-200 flex flex-col shrink-0 transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <button
            onClick={() => selectNav("overview")}
            className="text-left focus:outline-none cursor-pointer"
          >
            <div className="font-display text-lg font-bold text-white tracking-tight leading-none whitespace-nowrap">
              NUREVIQ
            </div>
            <div className="text-[11px] text-slate-300 mt-1 whitespace-nowrap">
              AI Growth Agent
            </div>
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.key;
            return (
              <button
                key={item.key}
                onClick={() => selectNav(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? "bg-[#1A3B66] text-white"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-white/10 text-[11px] text-slate-400">
          <div>GDG Peshawar BuildSprint 2026</div>
          <div className="text-slate-300 mt-0.5">Ubaid Ur Rehman · Synthetic Data</div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate whitespace-nowrap">
              <span>NUREVIQ</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-medium text-[#0B1F3A]">{currentItem.label}</span>
            </div>
          </div>

          <button
            onClick={() =>
              selectNav(active === "scenarios" ? "agent" : "scenarios")
            }
            className="px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {active === "scenarios" ? "Ask Growth Agent" : "Replan Scenario"}
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto">
          {active === "overview" && <OverviewView onNavigate={selectNav} />}
          {active === "agent" && <AgentView />}
          {active === "merchants" && <MerchantsView />}
          {active === "segments" && <SegmentsView />}
          {active === "analytics" && <SalesAnalyticsView />}
          {active === "planner" && (
            <CampaignPlannerView onSubmitted={() => selectNav("approvals")} />
          )}
          {active === "approvals" && <ApprovalCenterView />}
          {active === "activity" && (
            <AgentActivityView onOpenAgent={() => selectNav("agent")} />
          )}
          {active === "scenarios" && (
            <TestScenariosView onSentToApproval={() => selectNav("approvals")} />
          )}
        </main>
      </div>
    </div>
  );
}
