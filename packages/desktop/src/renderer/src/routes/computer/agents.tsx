import type { AgentCard } from "@dark-matter/contracts";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { Page } from "@/components/page";
import { PageHead } from "@/components/page-head";
import { StatusDot } from "@/components/status-dot";
import { useTRPC } from "@/lib/trpc";

export const Route = createFileRoute("/computer/agents")({ component: Agents });

function Card({ agent }: { agent: AgentCard }) {
  return (
    <div data-testid="agent-card" className="flex flex-col gap-3 rounded-xl border px-5 py-4">
      <div className="flex items-center gap-2">
        <StatusDot tone="healthy" />
        <h2 className="font-semibold text-section">{agent.name}</h2>
        <span className="ml-auto text-muted-foreground text-meta">Installed</span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-meta">
        <dt className="text-muted-foreground">Global skill folder</dt>
        <dd className="truncate font-mono">{agent.globalSkillFolder}</dd>
        <dt className="text-muted-foreground">Global Skills</dt>
        <dd>
          {agent.globalSkillCount === null ? (
            "–"
          ) : (
            <Link to="/inbox" className="inline-flex items-center gap-0.5 tabular-nums hover:underline">
              {agent.globalSkillCount}
              <ChevronRight className="size-3" />
            </Link>
          )}
        </dd>
        <dt className="text-muted-foreground">Agent-managed Skills</dt>
        <dd data-testid="agent-managed-count">
          {agent.managedSkillCount === null ? (
            "–"
          ) : (
            <Link to="/inbox" className="inline-flex items-center gap-0.5 tabular-nums hover:underline">
              {agent.managedSkillCount}
              <ChevronRight className="size-3" />
            </Link>
          )}
        </dd>
        {agent.managedMcpServerCount !== null && (
          <>
            <dt className="text-muted-foreground">Agent-managed MCP</dt>
            <dd data-testid="agent-managed-mcp-count" title={agent.managedMcpNotes.join("\n")}>
              <Link
                to="/computer/mcp-servers"
                className="inline-flex items-center gap-0.5 tabular-nums hover:underline"
              >
                {agent.managedMcpServerCount}
                <ChevronRight className="size-3" />
              </Link>
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">MCP config</dt>
        <dd data-testid="agent-mcp-config" className="truncate font-mono">
          {agent.mcpConfig ?? "No MCP Servers"}
          {agent.globalMcpServerCount !== null && agent.globalMcpServerCount > 0 && (
            <Link to="/inbox" className="ml-2 inline-flex items-center gap-0.5 font-sans tabular-nums hover:underline">
              {agent.globalMcpServerCount} global
              <ChevronRight className="size-3" />
            </Link>
          )}
        </dd>
      </dl>
    </div>
  );
}

function Agents() {
  const trpc = useTRPC();
  const agents = useQuery(trpc.agents.list.queryOptions());
  // `.agents` is a shared skills folder, not an Agent: only real Agents get a card.
  const installed = (agents.data ?? []).filter((agent) => agent.id !== "agents" && agent.detected);
  const scanned = agents.data?.some((agent) => agent.detected !== null);

  return (
    <Page>
      <PageHead
        title="Agents"
        summary={`${installed.length} installed`}
        status="Agents installed on this computer, from the last Scan"
      />
      {installed.length === 0 ? (
        <p className="text-muted-foreground text-body">{scanned ? "No Agents installed." : "Not scanned yet."}</p>
      ) : (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {installed.map((agent) => (
            <Card key={agent.id} agent={agent} />
          ))}
        </section>
      )}
    </Page>
  );
}
