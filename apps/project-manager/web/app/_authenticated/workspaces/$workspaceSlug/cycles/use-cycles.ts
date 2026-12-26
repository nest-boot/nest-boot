import { useQuery } from "@apollo/client/react";
import { useEffect, useRef } from "react";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql";
import { workspaceRequest } from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { useWorkspaceToday } from "../hooks/use-workspace-today";

const cyclesQuery = graphql(`
  query WorkspaceCycles($after: String) {
    currentWorkspace {
      id
      activeCycle {
        id
        number
      }
      settings {
        cyclesEnabled
        cycleDuration
        cycleStartDay
        cycleCooldownTime
        upcomingCycleCount
        cycleIssueAutoAssignStarted
        cycleIssueAutoAssignCompleted
        cycleLockToActive
      }
      cycles(first: 20, after: $after) {
        edges {
          node {
            id
            number
            name
            description
            closedAt
            isActive
            isFuture
            isNext
            isPast
            isPrevious
            startDate
            endDate
          }
        }
        pageInfo {
          endCursor
          hasNextPage
        }
      }
    }
  }
`);

export function useCycles(after?: string | null) {
  const canRead = useAbility().can("read", "Cycle");
  const workspace = useSelectedWorkspaceContext();
  const today = useWorkspaceToday();
  const lastDay = useRef(today);
  const query = useQuery(cyclesQuery, {
    context: workspaceRequest(workspace.slug),
    variables: { after },
    skip: !canRead,
    fetchPolicy: "no-cache",
  });
  const { refetch } = query;
  useEffect(() => {
    if (canRead && lastDay.current !== today) {
      lastDay.current = today;
      void refetch().catch(() => undefined);
    }
  }, [today, refetch, canRead]);
  return { ...query, today };
}
